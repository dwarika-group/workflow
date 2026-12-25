import type { Request, Response } from 'express';
import { emitToAll } from 'core/emitter';
import { err } from 'util/errors.util';
import logger from 'util/logger.util';
import { sendSuccess } from 'util/response.util';
import { sendStoredFile } from 'util/file.util';
import type { DeviceParam } from 'modules/attendance/attendance.validation';
import { resolveEmployeeFile } from 'modules/employees/employees.storage';
import { listEmployees } from 'modules/employees/employees.service';
import type {
    DeviceEmployeeParam,
    DeviceEmployeesQuery,
    DeviceFormBody,
    ListQuery,
    PairingCodeBody,
    PunchEntry,
    SearchQuery,
    ScreensaverFileParam,
    ScreensaverCreateBody,
    ScreensaverModifyBody,
} from './devices.validation';
import { resolveDeviceScreensaverFile } from './devices.storage';
import {
    createPairingCode,
    deleteDevice,
    fetchDevices,
    fetchDeviceSearch,
    listDeviceScreensavers,
    modifyDevice,
    pairDevice,
    registerDevice,
    removeDeviceScreensaver,
    shapePairedDevice,
    createDeviceScreensaver,
    modifyDeviceScreensaver,
    hasDeviceScreensaverFile,
} from './devices.service';
import { emitDeviceEvent, emitDeviceModify } from './devices.socket';
import { findDeviceEmployeePhoto, pickDeviceListEmployee } from './devices.employees';
import { recordDevicePunches } from './devices.punches';
import { recordDeviceActivity, withDeviceActivity } from './devices.activity';
import { DEVICE_APP, DEVICE_APP_PATH } from './devices.constants';
import { rotateDeviceAccessToken } from './devices.token';

export const listDevices = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as ListQuery;
    const { devices, pagination } = await fetchDevices(page, order);
    return sendSuccess(res)
        .data({ devices: await withDeviceActivity(devices), pagination })
        .send();
};

export const searchDevices = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as SearchQuery;
    const { devices, pagination } = await fetchDeviceSearch(q, page, order);
    return sendSuccess(res)
        .data({ devices: await withDeviceActivity(devices), pagination })
        .send();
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
    if (device.status === 'ENABLED') emitDeviceModify(device);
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
    const { page } = req.query as unknown as DeviceEmployeesQuery;
    const { employees, pagination } = await listEmployees(page);
    return sendSuccess(res)
        .data({ employees: employees.map(pickDeviceListEmployee), pagination })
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
    const { device } = req.device!;
    const records = await recordDevicePunches(device, req.body as PunchEntry[]);
    records.forEach((record) => emitToAll('attendance:records:create', { record }));
    recordDeviceActivity(device.id, new Date()).catch((error: Error) =>
        logger.warn(`[Devices] Could not record activity for ${device.id}: ${error.message}`),
    );
    return sendSuccess(res).message('Punches recorded.').send();
};

export const listScreensavers = async (req: Request, res: Response) => {
    return sendSuccess(res)
        .data(await listDeviceScreensavers((req.params as unknown as DeviceParam).device_id))
        .send();
};

export const showScreensaver = async (req: Request, res: Response) => {
    const { device_id: deviceId, filename } = req.params as unknown as ScreensaverFileParam;
    if (!(await hasDeviceScreensaverFile(deviceId, filename))) throw err('Screensaver no longer exists.', 404);
    await sendStoredFile(res, resolveDeviceScreensaverFile(deviceId, filename));
};

export const createScreensaver = async (req: Request, res: Response) => {
    const { device_id: deviceId } = req.params as unknown as DeviceParam;
    const { name } = req.body as ScreensaverCreateBody;
    const screensaver = await createDeviceScreensaver(deviceId, name, req.file);
    return sendSuccess(res).message('Screensaver uploaded.').data({ screensaver }).code(201).send();
};

export const modifyScreensaver = async (req: Request, res: Response) => {
    const { device_id: deviceId, filename } = req.params as unknown as ScreensaverFileParam;
    const { name } = req.body as ScreensaverModifyBody;
    const screensaver = await modifyDeviceScreensaver(deviceId, filename, name);
    return sendSuccess(res).message('Screensaver updated.').data({ screensaver }).send();
};

export const removeScreensaver = async (req: Request, res: Response) => {
    const { device_id: deviceId, filename } = req.params as unknown as ScreensaverFileParam;
    await removeDeviceScreensaver(deviceId, filename);
    return res.status(204).end();
};

export const downloadDeviceApp = async (req: Request, res: Response) => {
    await sendStoredFile(res, { key: DEVICE_APP.key, path: DEVICE_APP_PATH, contentType: DEVICE_APP.contentType });
};
