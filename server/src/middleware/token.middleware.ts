import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { sendError } from 'util/response.util';
import { resolveUser } from 'util/user.util';
import type { JwtPayload } from 'util/types.util';
import type { HttpError } from 'util/errors.util';
import { cookieValues, verifyAccess, verifyFirst, verifyRefresh } from 'util/token.util';
import { clearForeignAuthCookie, setAccessCookie, setRefreshCookie } from 'modules/authenticate/authenticate.cookies';

type VerifyFn = (token: string) => Promise<JwtPayload>;

const authenticate = async (
    req: Request,
    res: Response,
    next: NextFunction,
    verifyFn: VerifyFn,
    cookieName: 'access' | 'refresh',
    keepCookie: (res: Response, token: string, expiresAt?: number) => void,
) => {
    const tokens = cookieValues(req.headers.cookie, cookieName);
    try {
        const { token, decoded } = await verifyFirst(tokens, verifyFn);
        req.cookies = { ...req.cookies, [cookieName]: token };
        const user = await resolveUser(decoded.sub);

        if (!user || user.deleted_at) {
            throw Object.assign(new Error('User inactive or missing.'), { code: 401 });
        }

        if (tokens.length > 1) clearForeignAuthCookie(res, req.hostname, cookieName);
        if (tokens.length > 1 || cookieName === 'refresh') keepCookie(res, token, decoded.exp);

        req.user = user;
        req.decoded = decoded;
        next();
    } catch (e) {
        const error = e as HttpError;
        if (error.code === 401 && tokens.length) clearForeignAuthCookie(res, req.hostname, cookieName);
        logger.warn(`[Auth] ${req.method} ${req.originalUrl} - ${error.message}`);
        return sendError(res)
            .message(error.code === 401 ? error.message : 'Authentication is temporarily unavailable.')
            .code(error.code === 401 ? 401 : 503)
            .send();
    }
};

export const access = (req: Request, res: Response, next: NextFunction) => {
    return authenticate(req, res, next, verifyAccess, 'access', setAccessCookie);
};

export const refresh = (req: Request, res: Response, next: NextFunction) => {
    return authenticate(req, res, next, verifyRefresh, 'refresh', setRefreshCookie);
};
