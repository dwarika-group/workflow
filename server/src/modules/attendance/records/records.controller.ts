import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { err } from 'util/errors.util';
import type { EmployeeParam } from 'modules/attendance/attendance.validation';
import type { ListQuery } from './records.validation';
import { fetchDeviceOptions } from '../devices/devices.service';
import { listAttendance } from './records.service';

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
