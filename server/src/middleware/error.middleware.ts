import express from 'express';
import type { Request, Response, NextFunction, RequestHandler, Router } from 'express';
import { sendError } from 'util/response.util';
import logger from 'util/logger.util';
import type { HttpError } from 'util/errors.util';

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

export const errorHandler = (err: HttpError, req: Request, res: Response, _next: NextFunction) => {
    logger.error(`[${req.method}] ${req.originalUrl} - ${err.message}`);

    if (err.stack) {
        logger.error(err.stack);
    }

    return sendError(res)
        .message(err.message)
        .error((err as HttpError & { error?: unknown }).error)
        .code(httpStatus(err.code))
        .send();
};
