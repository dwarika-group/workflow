import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import type { Request, Response } from 'express';
import { redis } from 'config/cache.config';
import { sendError } from 'util/response.util';
import { getDeviceCode } from 'util/device.util';
import logger from 'util/logger.util';
import { Restriction } from 'util/restriction';

const WINDOW_MS = 5 * 60 * 1000;
const MAX_REQUESTS = parseInt(process.env.RATE_LIMIT_MAX as string, 10);

export const limited = rateLimit({
    validate: false,
    store: new RedisStore({
        sendCommand: async (...args: string[]) => redis.call(...(args as [string, ...string[]])) as never,
        prefix: 'v1:requests:limit:',
    }),
    windowMs: WINDOW_MS,
    limit: MAX_REQUESTS,
    keyGenerator: getDeviceCode,
    handler: (req: Request, res: Response) => {
        logger.warn(`[RateLimit] ${req.method} ${req.originalUrl}` + ` - Limit exhausted for: ${getDeviceCode(req)}`);

        const rateLimitInfo = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit;
        const resetAt = rateLimitInfo?.resetTime
            ? Math.floor(rateLimitInfo.resetTime.getTime() / 1000)
            : Math.floor((Date.now() + WINDOW_MS) / 1000);

        return sendError(res)
            .message('You have made too many requests recently.')
            .code(429)
            .data({ restriction: Restriction.QUOTA_EXHAUSTED, release_at: resetAt })
            .send();
    },
    standardHeaders: true,
    legacyHeaders: false,
});
