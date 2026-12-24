import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { sendError } from 'util/response.util';
import { validate } from './validation.middleware';
import type { ValidationSchema } from './validation.middleware';
import logger from 'util/logger.util';
import { Restriction } from 'util/restriction';
import { APP_KEY } from 'config/env.config';

const iHeader: ValidationSchema = { schema: z.object({ certificate: z.string() }).passthrough(), type: 'headers' };

const CLOCK_SKEW_THRESHOLD_MS = 60 * 1000;

const buildClockSkewMessage = (driftMs: number): string => {
    const minutes = Math.max(1, Math.round(Math.abs(driftMs) / 60000));
    const direction = driftMs > 0 ? 'behind' : 'ahead';
    const unit = minutes === 1 ? 'minute' : 'minutes';
    return `Your device clock is ${minutes} ${unit} ${direction}.`;
};

const authenticate = (req: Request, res: Response, next: NextFunction) => {
    const { certificate } = req.headers;

    if (certificate !== APP_KEY) {
        logger.warn(`[Certify] ${req.method} ${req.originalUrl}` + ' - Application certificate is invalid.');
        return sendError(res)
            .message('Invalid or missing app certificate.')
            .code(401)
            .data({ restriction: Restriction.BUILD_OUTDATED })
            .send();
    }

    const clientTime = parseInt(String(req.headers['x-client-time'] ?? ''), 10);
    if (!Number.isNaN(clientTime)) {
        const drift = Date.now() - clientTime;
        if (Math.abs(drift) > CLOCK_SKEW_THRESHOLD_MS) {
            logger.warn(`[Certify] ${req.method} ${req.originalUrl}` + ` - Client clock drift: ${drift}ms.`);
            return sendError(res)
                .message(buildClockSkewMessage(drift))
                .code(400)
                .data({ restriction: Restriction.CLOCK_SKEWED })
                .send();
        }
    }

    next();
};

const CERTIFY_EXEMPT_RE =
    /^\/attendance\/devices\/[^/]+\/(code\/verify|token\/refresh|employees(\/[^/]+\/photo)?|records\/create)$/;
const DEVICE_OR_WEB_RE = /^\/attendance\/devices\/[^/]+\/screensavers(\/[^/]+\/show)?$/;
const STORAGE_SHOW_RE = /^\/storage\/[^/]+\/show$/;

const certifyRouter = express.Router();
certifyRouter.use([validate(iHeader), authenticate]);

export const certify = (req: Request, res: Response, next: NextFunction) => {
    if (CERTIFY_EXEMPT_RE.test(req.path)) return next();
    if (STORAGE_SHOW_RE.test(req.path)) return next();
    if (DEVICE_OR_WEB_RE.test(req.path) && req.headers.authorization) return next();
    certifyRouter(req, res, next);
};
