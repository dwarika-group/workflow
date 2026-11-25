import { redis, getCacheRevision, singleFlight, jitter, REDIS_TTL } from 'config/cache.config';
import { err } from 'util/errors.util';
import { zonedUtcOffsetMinutes } from 'util/timezone.util';
import { SYSTEM_DEVICE_ID, DEVICES_REVISION_KEY, DEVICES_LIST_KEY, DEVICE_TIMEZONE_KEY } from './devices.constants';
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
    findDeviceMetadata,
    findDeviceWifi,
    type DeviceMetadata,
    updateDeviceRow,
} from './devices.model';
import { shapeDevice } from './devices.view';

const loadDeviceMetadata = async (): Promise<DeviceMetadata[]> => {
    const revision = await getCacheRevision(DEVICES_REVISION_KEY);
    const key = DEVICES_LIST_KEY(revision);
    const cached = await redis.get(key);
    if (cached) {
        const devices = JSON.parse(cached) as (Omit<DeviceMetadata, 'created_at'> & { created_at: string })[];
        return devices.map((device) => ({ ...device, created_at: new Date(device.created_at) }));
    }

    return singleFlight(key, async () => {
        const devices = await findDeviceMetadata();
        await redis.set(key, JSON.stringify(devices), 'EX', jitter(REDIS_TTL));
        return devices;
    });
};

export const fetchDevices = async (): Promise<ShapedDevice[]> => {
    const devices = await loadDeviceMetadata();
    if (devices.length === 0) return [];
    const wifiById = new Map((await findDeviceWifi(devices.map(({ id }) => id))).map((wifi) => [wifi.id, wifi]));
    return devices.flatMap((device) => {
        const wifi = wifiById.get(device.id);
        return wifi ? [shapeDevice({ ...device, ...wifi })] : [];
    });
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
    await redis.del(DEVICES_REVISION_KEY);
    return shapeDevice(device);
};

export const modifyDevice = async (
    id: string,
    { name, wifi_ssid, wifi_password, timezone }: DeviceUpdateBody,
): Promise<ShapedDevice> => {
    const exists = await findDeviceId(id);
    if (!exists) throw err('Device could not be found.', 404);

    const device = await updateDeviceRow(id, { name, wifi_ssid, wifi_password, timezone });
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

const loadDeviceTimezone = async (id: string): Promise<string> => {
    const revision = await getCacheRevision(DEVICES_REVISION_KEY);
    const key = DEVICE_TIMEZONE_KEY(id, revision);
    const cached = await redis.get(key);
    if (cached !== null) return cached;

    return singleFlight(key, async () => {
        const device = await findDeviceWithTimezone(id);
        if (!device) throw err('Device could not be found.', 404);
        await redis.set(key, device.timezone, 'EX', jitter(REDIS_TTL));
        return device.timezone;
    });
};

export const fetchDeviceTime = async (id: string): Promise<GetTimeResult> => {
    const offsetMin = zonedUtcOffsetMinutes(await loadDeviceTimezone(id));
    const local = new Date(Date.now() + offsetMin * 60000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`;
    return { timestamp, day_of_week: local.getUTCDay() };
};
