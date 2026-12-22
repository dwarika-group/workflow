import type { Request, Response } from 'express';
import { emitToAll } from 'core/emitter';
import { err } from 'util/errors.util';
import { sendSuccess } from 'util/response.util';
import { sendStoredFile } from 'util/file.util';
import type { DeviceParam } from 'modules/attendance/attendance.validation';
import { resolveEmployeeFile } from 'modules/employees/employees.storage';
import type {
    DeviceEmployeeParam,
    DeviceFormBody,
    ListQuery,
    PairingCodeBody,
    PunchEntry,
    SearchQuery,
} from './devices.validation';
import {
    createPairingCode,
    deleteDevice,
    fetchDevices,
    fetchDeviceSearch,
    modifyDevice,
    pairDevice,
    registerDevice,
    shapePairedDevice,
} from './devices.service';
import { emitDeviceEvent } from './devices.socket';
import { findDeviceEmployeePhoto, findDeviceEmployees, shapeDeviceEmployee } from './devices.employees';
import { recordDevicePunches } from './devices.punches';
import { DEVICE_APP, DEVICE_APP_PATH } from './devices.constants';
import { rotateDeviceAccessToken } from './devices.token';

export const listDevices = async (req: Request, res: Response) => {
    const { order } = req.query as unknown as ListQuery;
    const result = await fetchDevices(order);
    return sendSuccess(res).data(result).send();
};

export const searchDevices = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as SearchQuery;
    const result = await fetchDeviceSearch(q, page, order);
    return sendSuccess(res).data(result).send();
};

export const createDevice = async (req: Request, res: Response) => {
    const device = await registerDevice(req.body as DeviceFormBody);
    await emitDeviceEvent('attendance:device:create', { device });
    return sendSuccess(res).message('Device created.').data(device).code(201).send();
};

export const updateDevice = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    const device = await modifyDevice(id, req.body as DeviceFormBody);
    await emitDeviceEvent('attendance:device:modify', { device });
    return sendSuccess(res).message('Device updated.').data(device).send();
};

export const removeDevice = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    if (await deleteDevice(id)) await emitDeviceEvent('attendance:device:remove', { id });
    return res.status(204).end();
};

export const createDevicePairing = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    const result = await createPairingCode(id);
    return sendSuccess(res).message('Pairing code created.').data(result).code(201).send();
};

export const issueDeviceTokens = async (req: Request, res: Response) => {
    const { device_id: id } = req.params as unknown as DeviceParam;
    const { code } = req.body as PairingCodeBody;
    const { device, auth } = await pairDevice(id, code);
    return sendSuccess(res)
        .message('Device paired successfully.')
        .auth(auth)
        .data({ device: shapePairedDevice(device) })
        .send();
};

export const refreshDeviceToken = (req: Request, res: Response) => {
    const { device, token } = req.device!;
    return sendSuccess(res)
        .message('Token refreshed successfully.')
        .auth({ access_token: rotateDeviceAccessToken(token) })
        .data({ device: shapePairedDevice(device) })
        .send();
};

export const listDeviceEmployees = async (req: Request, res: Response) => {
    const { id } = req.device!.device;
    const rows = await findDeviceEmployees();
    return sendSuccess(res)
        .data(rows.map((row) => shapeDeviceEmployee(id, row)))
        .send();
};

export const showDeviceEmployeePhoto = async (req: Request, res: Response) => {
    const { employee_id: employeeId } = req.params as unknown as DeviceEmployeeParam;
    const { employee, photo } = await findDeviceEmployeePhoto(employeeId);
    if (!employee) throw err('Employee no longer exists.', 404);
    if (!photo) throw err('Photo no longer exists.', 404);
    return sendStoredFile(res, resolveEmployeeFile(employeeId, 'photo', photo));
};

export const createDevicePunches = async (req: Request, res: Response) => {
    const { accepted, rejected, records } = await recordDevicePunches(req.device!.device, req.body as PunchEntry[]);
    records.forEach((record) => emitToAll('attendance:records:create', { record }));
    return sendSuccess(res).message('Punches recorded.').data({ accepted, rejected }).send();
};

export const downloadDeviceApp = async (req: Request, res: Response) => {
    await sendStoredFile(res, { key: DEVICE_APP.key, path: DEVICE_APP_PATH, contentType: DEVICE_APP.contentType });
};
