import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { sendError } from 'util/response.util';

export const csrf = (req: Request, res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

    const cookieToken = req.cookies?.csrf;
    const headerToken = req.headers['x-csrf-token'];

    if (!cookieToken || !headerToken || cookieToken !== headerToken) {
        logger.warn(`[CSRF] ${req.method} ${req.originalUrl} - Invalid CSRF token.`);
        return sendError(res).message('Invalid or missing CSRF token.').code(403).send();
    }

    next();
};
