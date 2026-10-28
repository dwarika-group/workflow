import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { sendError } from 'util/response.util';
import { resolvePermissions } from 'util/user.util';
import type { HttpError } from 'util/errors.util';

export const permit =
    (module: string, mode: 'READ' | 'WRITE') => async (req: Request, res: Response, next: NextFunction) => {
        try {
            const permissions = await resolvePermissions(req.user!.id);
            const perm = permissions.find((p) => p.module === module);

            if (!perm) {
                throw Object.assign(new Error('Access denied for this action.'), { code: 403 });
            }

            if (mode === 'WRITE' && perm.status !== 'WRITE') {
                throw Object.assign(new Error('Write access denied for module.'), { code: 403 });
            }

            req.isWrite = perm.status === 'WRITE';
            next();
        } catch (e) {
            const error = e as HttpError;
            logger.warn(`[Permit] ${req.method} ${req.originalUrl} - ${error.message}`);
            return sendError(res)
                .message(error.message)
                .code(error.code || 403)
                .send();
        }
    };

export const permitLeave = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const permissions = await resolvePermissions(req.user!.id);
        const hasTimetablesWrite = permissions.some((p) => p.module === 'TIMETABLES' && p.status === 'WRITE');
        const hasAttendanceWrite = permissions.some((p) => p.module === 'ATTENDANCE' && p.status === 'WRITE');
        const hasAttendanceRead = permissions.some((p) => p.module === 'ATTENDANCE');
        if (!hasTimetablesWrite && !hasAttendanceRead) {
            throw Object.assign(new Error('Access denied for this action.'), { code: 403 });
        }
        req.leaveAnyEmployee = hasTimetablesWrite || hasAttendanceWrite;
        next();
    } catch (e) {
        const error = e as HttpError;
        logger.warn(`[Permit] ${req.method} ${req.originalUrl} - ${error.message}`);
        return sendError(res)
            .message(error.message)
            .code(error.code || 403)
            .send();
    }
};
