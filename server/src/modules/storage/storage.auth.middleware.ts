import type { Request, Response, NextFunction } from 'express';
import type { HttpError } from 'util/errors.util';
import { resolveUser } from 'util/user.util';
import { cookieValues, verifyAccess, verifyFirst } from 'util/token.util';

export const optionalAccess = async (req: Request, _res: Response, next: NextFunction) => {
    const tokens = cookieValues(req.headers.cookie, 'access');
    if (!tokens.length) return next();
    try {
        const { decoded } = await verifyFirst(tokens, verifyAccess);
        const user = await resolveUser(decoded.sub);
        if (user && !user.deleted_at) {
            req.user = user;
            req.decoded = decoded;
        }
    } catch (e) {
        if ((e as HttpError).code !== 401) throw e;
    }
    return next();
};
