import express from 'express';
import type { Request, Response, NextFunction, RequestHandler, Router } from 'express';
import { sendError } from 'util/response.util';
import logger from 'util/logger.util';

type AnyHandler = RequestHandler | Router | ((req: Request, res: Response, next: NextFunction) => unknown);

const safe = (fn: AnyHandler) => async (req: Request, res: Response, next: NextFunction) => {
    try {
        await (fn as RequestHandler)(req, res, next);
    } catch (err) {
        next(err);
    }
};

const isRouter = (fn: unknown): fn is Router =>
    typeof fn === 'function' && Array.isArray((fn as { stack?: unknown }).stack);

const wrap = (fn: unknown): unknown => {
    if (typeof fn !== 'function') return fn;
    if (isRouter(fn)) return fn;
    return safe(fn as AnyHandler);
};

const wrapArg = (arg: unknown): unknown => {
    if (typeof arg === 'string') return arg;
    if (Array.isArray(arg)) return arg.map(wrap);
    return wrap(arg);
};

const resolveMiddlewares = (arg: unknown): unknown[] | null => {
    if (Array.isArray(arg)) return arg;
    if (typeof arg === 'function' && arg.length === 0) return (arg as () => unknown[])();
    return null;
};

type RouteMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export const safeRouter = (): Router => {
    const router = express.Router({ mergeParams: true });

    for (const method of ['get', 'post', 'put', 'patch', 'delete'] as RouteMethod[]) {
        const orig = router[method].bind(router);
        (router as unknown as Record<RouteMethod, (...args: unknown[]) => Router>)[method] = (
            path: unknown,
            handler: unknown,
            middlewaresArg?: unknown,
        ) => {
            const middlewares = middlewaresArg !== undefined ? (resolveMiddlewares(middlewaresArg) ?? []) : [];
            return (orig as (...args: unknown[]) => Router)(path, ...middlewares.map(wrap), wrap(handler));
        };
    }

    const origUse = router.use.bind(router);
    router.use = ((...args: unknown[]) =>
        (origUse as (...a: unknown[]) => Router)(...args.map(wrapArg))) as Router['use'];

    return router;
};

const httpStatus = (code: unknown): number => {
    const n = parseInt(String(code), 10);
    return n >= 100 && n <= 599 ? n : 500;
};

type ThrownError = Error & { code?: unknown; status?: unknown; type?: unknown; error?: unknown; data?: unknown };

interface ErrorReply {
    code: number;
    message: string;
}

const UNEXPECTED_ERROR: ErrorReply = { code: 500, message: 'Unexpected server error.' };

const PRISMA_ERRORS: Record<string, ErrorReply> = {
    P2002: { code: 409, message: 'Record already exists.' },
    P2003: { code: 409, message: 'Linked record no longer exists.' },
    P2025: { code: 404, message: 'Record no longer exists.' },
};

const REQUEST_ERRORS: Record<string, string> = {
    'entity.parse.failed': 'Request body is invalid.',
    'entity.too.large': 'Request body is too large.',
};

const describeError = (err: ThrownError): ErrorReply => {
    if (typeof err.code === 'number') return { code: httpStatus(err.code), message: err.message };
    if (typeof err.code === 'string' && PRISMA_ERRORS[err.code]) return PRISMA_ERRORS[err.code]!;
    if (typeof err.status === 'number' && err.status >= 400 && err.status < 500) {
        return { code: err.status, message: REQUEST_ERRORS[String(err.type)] ?? 'Request is not valid.' };
    }
    return UNEXPECTED_ERROR;
};

export const errorHandler = (err: ThrownError, req: Request, res: Response, _next: NextFunction) => {
    logger.error(`[${req.method}] ${req.originalUrl} - ${err.message}`);

    if (err.stack) {
        logger.error(err.stack);
    }

    const { code, message } = describeError(err);

    return sendError(res).message(message).error(err.error).data(err.data).code(code).send();
};
