import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { createActivity } from 'modules/attendance/activity/activity.model';

export const trackActivity = (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
        const employeeId = req.user?.id;
        if (!employeeId) return;

        const route = req.originalUrl.split('?')[0]!;
        createActivity(employeeId, route).catch((e: Error) =>
            logger.error(`[ActivityTracking] Failed to record ${route} for ${employeeId}: ${e.message}`),
        );
    });
    next();
};
