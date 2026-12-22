import { redis, getCacheRevision } from 'config/cache.config';
import { err } from 'util/errors.util';
import { SYSTEM_DEVICE_ID, DEVICES_REVISION_KEY } from './devices.constants';
import { invalidateAllAttendanceCaches } from 'modules/attendance/records/records.service';
import type { ShapedDevice, DeviceCreateBody, DeviceUpdateBody } from './devices.types';
import {
    DEVICE_LIMIT,
    countDevices,
    createDeviceRow,
    deleteDeviceRow,
    findDeviceId,
    updateDeviceRow,
} from './devices.model';
import { shapeDevice } from './devices.view';
import { loadDeviceMetadata } from './devices.cache';

export const fetchDeviceOptions = async () => {
    const devices = await loadDeviceMetadata(await getCacheRevision(DEVICES_REVISION_KEY));
    return devices.map(({ id, name, timezone }) => ({ id, name, timezone }));
};

export const fetchDevices = async (): Promise<ShapedDevice[]> => {
    const devices = await loadDeviceMetadata(await getCacheRevision(DEVICES_REVISION_KEY));
    return devices.map(shapeDevice);
};

export const registerDevice = async ({ name, timezone }: DeviceCreateBody): Promise<ShapedDevice> => {
    const count = await countDevices();
    if (count >= DEVICE_LIMIT) throw err('Device limit has been reached.', 409);
    const device = await createDeviceRow({ name, timezone });
    await redis.del(DEVICES_REVISION_KEY);
    return shapeDevice(device);
};

export const modifyDevice = async (id: string, { name, timezone }: DeviceUpdateBody): Promise<ShapedDevice> => {
    const exists = await findDeviceId(id);
    if (!exists) throw err('Device could not be found.', 404);

    const device = await updateDeviceRow(id, { name, timezone });
    await Promise.all([redis.del(DEVICES_REVISION_KEY), invalidateAllAttendanceCaches()]);
    return shapeDevice(device);
};

export const deleteDevice = async (id: string): Promise<void> => {
    if (id === SYSTEM_DEVICE_ID) throw err('Cannot remove system device.', 403);
    const exists = await findDeviceId(id);
    if (!exists) throw err('Device could not be found.', 404);
    await deleteDeviceRow(id);
    await Promise.all([redis.del(DEVICES_REVISION_KEY), invalidateAllAttendanceCaches()]);
};
