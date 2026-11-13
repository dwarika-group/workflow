import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { createActivity } from 'modules/attendance/activity/activity.model';

export const trackActivity = (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
        const employeeId = req.user?.id;
        if (!employeeId) return;

        createActivity(employeeId).catch((e: Error) =>
            logger.error(`[ActivityTracking] Failed to record activity for ${employeeId}: ${e.message}`),
        );
    });
    next();
};
