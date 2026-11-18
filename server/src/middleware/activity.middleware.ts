import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { createActivity } from 'modules/attendance/activity/activity.model';
import { emitToAll } from 'core/emitter';
import { employeePresence } from 'util/activity.util';

export const trackActivity = (req: Request, res: Response, next: NextFunction): void => {
    // Socket transport is separate from authenticated API usage.
    if (req.path === '/api/v1/ws' || req.path.startsWith('/api/v1/ws/')) {
        next();
        return;
    }
    res.once('finish', () => {
        const employeeId = req.user?.id;
        if (!employeeId) return;

        createActivity(employeeId)
            .then((activity) => {
                emitToAll('employees:activity', {
                    employees: [{ id: employeeId, ...employeePresence([activity], activity.created_at.getTime()) }],
                });
            })
            .catch((e: Error) =>
                logger.error(`[ActivityTracking] Failed to record activity for ${employeeId}: ${e.message}`),
            );
    });
    next();
};
