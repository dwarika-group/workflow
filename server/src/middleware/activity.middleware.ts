import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { recordActivity } from 'modules/attendance/activity/activity.service';

export const trackActivity = (req: Request, res: Response, next: NextFunction): void => {
    // Socket transport is separate from authenticated API usage.
    if (
        req.path === '/api/v1/ws' ||
        req.path.startsWith('/api/v1/ws/') ||
        req.path === '/api/v1/authenticate/token/refresh' ||
        ((req.method === 'GET' || req.method === 'HEAD') && req.headers?.['x-activity'] === 'passive')
    ) {
        next();
        return;
    }
    res.once('finish', () => {
        const employeeId = req.user?.id;
        if (!employeeId || res.statusCode >= 400) return;

        recordActivity(employeeId).catch((e: Error) =>
            logger.error(`[ActivityTracking] Failed to record activity for ${employeeId}: ${e.message}`),
        );
    });
    next();
};
