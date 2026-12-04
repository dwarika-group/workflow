import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import type { DeviceParam } from 'modules/attendance/attendance.validation';
import type { DeviceCreateBody, DeviceUpdateBody } from './devices.validation';
import { deleteDevice, fetchDeviceTime, fetchDevices, modifyDevice, registerDevice } from './devices.service';

export const listDevices = async (_req: Request, res: Response) => {
    const result = await fetchDevices();
    return sendSuccess(res).data(result).send();
};

export const createDevice = async (req: Request, res: Response) => {
    const device = await registerDevice(req.body as DeviceCreateBody);
    emitToAll('attendance:device:create', { id: device.id });
    return sendSuccess(res).message('Device created.').data(device).code(201).send();
};

export const updateDevice = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    const device = await modifyDevice(id, req.body as DeviceUpdateBody);
    emitToAll('attendance:device:modify', { id: device.id });
    return sendSuccess(res).message('Device updated.').data(device).send();
};

export const removeDevice = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    await deleteDevice(id);
    emitToAll('attendance:device:remove', { id });
    return sendSuccess(res).message('Device removed.').send();
};

export const getTime = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    const result = await fetchDeviceTime(id);
    return sendSuccess(res).data(result).send();
};
