import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { createActivity } from 'modules/attendance/activity/activity.model';

export const trackActivity = (req: Request, res: Response, next: NextFunction): void => {
    // Automatic token renewal and socket transport traffic are not user actions.
    if (
        req.path === '/api/v1/authenticate/token/refresh' ||
        req.path === '/api/v1/ws' ||
        req.path.startsWith('/api/v1/ws/')
    ) {
        next();
        return;
    }
    res.on('finish', () => {
        const employeeId = req.user?.id;
        if (!employeeId) return;

        createActivity(employeeId).catch((e: Error) =>
            logger.error(`[ActivityTracking] Failed to record activity for ${employeeId}: ${e.message}`),
        );
    });
    next();
};
