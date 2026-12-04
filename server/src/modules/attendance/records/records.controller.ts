import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import { err } from 'util/errors.util';
import type { EmployeeParam } from 'modules/attendance/attendance.validation';
import type { ListQuery, CreateBody } from './records.validation';
import { fetchDeviceOptions } from '../devices/devices.service';
import { createAttendanceBatch, listAttendance } from './records.service';

export const listDeviceOptions = async (_req: Request, res: Response) => {
    const options = await fetchDeviceOptions();
    return sendSuccess(res).data(options).send();
};

export const list = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    if (!req.isWrite && id !== req.user!.id) {
        throw err('Only your own attendance allowed.', 403);
    }
    const result = await listAttendance(id, req.query as unknown as ListQuery);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const body = req.body as CreateBody;
    const isBatch = Array.isArray(body);
    const results = await createAttendanceBatch(isBatch ? body : [body]);
    results.forEach((record) => emitToAll('attendance:records:create', { record }));
    return sendSuccess(res)
        .message('Attendance recorded.')
        .data(isBatch ? results : results[0])
        .code(201)
        .send();
};
