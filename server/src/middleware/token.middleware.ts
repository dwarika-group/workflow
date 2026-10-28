import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { sendError } from 'util/response.util';
import { resolveUser } from 'util/user.util';
import type { JwtPayload } from 'util/types.util';
import type { HttpError } from 'util/errors.util';
import { verifyAccess, verifyRefresh } from 'util/token.util';

type VerifyFn = (token: string) => Promise<JwtPayload>;

const authenticate = async (
    req: Request,
    res: Response,
    next: NextFunction,
    verifyFn: VerifyFn,
    cookieName: string,
) => {
    try {
        const token = req.cookies?.[cookieName];
        if (!token) {
            throw Object.assign(new Error('Authentication is required here.'), { code: 401 });
        }

        const decoded = await verifyFn(token);
        const user = await resolveUser(decoded.id);

        if (!user || user.deleted_at) {
            throw Object.assign(new Error('User inactive or missing.'), { code: 401 });
        }

        req.user = user;
        req.decoded = decoded;
        next();
    } catch (e) {
        const error = e as HttpError;
        logger.warn(`[Auth] ${req.method} ${req.originalUrl} - ${error.message}`);
        return sendError(res)
            .message(error.message)
            .code(error.code || 401)
            .send();
    }
};

export const access = (req: Request, res: Response, next: NextFunction) => {
    return authenticate(req, res, next, verifyAccess, 'access');
};

export const refresh = (req: Request, res: Response, next: NextFunction) => {
    return authenticate(req, res, next, verifyRefresh, 'refresh');
};
