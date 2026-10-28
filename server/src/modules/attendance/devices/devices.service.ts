import { err } from 'util/errors.util';
import { zonedUtcOffsetMinutes } from 'util/timezone.util';
import { SYSTEM_DEVICE_ID } from './devices.constants';
import { invalidateAllAttendanceCaches } from 'modules/attendance/records/records.service';
import type { ShapedDevice, DeviceCreateBody, DeviceUpdateBody, GetTimeResult } from './devices.types';
import {
    DEVICE_LIMIT,
    countDevices,
    createDeviceRow,
    deleteDeviceRow,
    findDeviceByMacOrSerial,
    findDeviceId,
    findDeviceWithTimezone,
    findDevices,
    updateDeviceRow,
} from './devices.model';
import { shapeDevice } from './devices.view';

export const fetchDevices = async (): Promise<ShapedDevice[]> => {
    const devices = await findDevices();
    return devices.map(shapeDevice);
};

export const registerDevice = async ({
    name,
    serial_number,
    mac_address,
    wifi_ssid,
    wifi_password,
    timezone,
}: DeviceCreateBody): Promise<ShapedDevice> => {
    const count = await countDevices();
    if (count >= DEVICE_LIMIT) throw err('Device limit has been reached.', 409);
    const existing = await findDeviceByMacOrSerial(mac_address, serial_number);
    if (existing) throw err('MAC address already registered.', 409);
    const device = await createDeviceRow({ name, serial_number, mac_address, wifi_ssid, wifi_password, timezone });
    return shapeDevice(device);
};

export const modifyDevice = async (
    id: string,
    { name, wifi_ssid, wifi_password, timezone }: DeviceUpdateBody,
): Promise<ShapedDevice> => {
    const exists = await findDeviceId(id);
    if (!exists) throw err('Device could not be found.', 404);

    const device = await updateDeviceRow(id, { name, wifi_ssid, wifi_password, timezone });
    await invalidateAllAttendanceCaches();
    return shapeDevice(device);
};

export const deleteDevice = async (id: string): Promise<void> => {
    if (id === SYSTEM_DEVICE_ID) throw err('Cannot remove system device.', 403);
    const exists = await findDeviceId(id);
    if (!exists) throw err('Device could not be found.', 404);
    await deleteDeviceRow(id);
    await invalidateAllAttendanceCaches();
};

export const fetchDeviceTime = async (id: string): Promise<GetTimeResult> => {
    const device = await findDeviceWithTimezone(id);
    if (!device) throw err('Device could not be found.', 404);
    const offsetMin = zonedUtcOffsetMinutes(device.timezone);
    const local = new Date(Date.now() + offsetMin * 60000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`;
    return { timestamp, day_of_week: local.getUTCDay() };
};
