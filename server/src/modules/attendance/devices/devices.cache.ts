import { redisRecord } from 'config/redisRecord.config';
import { getCacheRevision, singleFlight, jitter } from 'config/cache.config';
import { DEVICES_REVISION_KEY, DEVICES_LIST_KEY, DEVICE_BASIC_KEY } from './devices.constants';
import { findDeviceBasic, findDeviceMetadata, type DeviceMetadata } from './devices.model';
import { REDIS_TTL } from 'config/env.config';

export const loadDeviceMetadata = async (revision: string): Promise<DeviceMetadata[]> => {
    const key = DEVICES_LIST_KEY(revision);
    const cached = await redisRecord.get(key);
    if (cached) {
        const devices = JSON.parse(cached) as (Omit<DeviceMetadata, 'created_at'> & { created_at: string })[];
        return devices.map((device) => ({ ...device, created_at: new Date(device.created_at) }));
    }

    return singleFlight(key, async () => {
        const devices = await findDeviceMetadata();
        await redisRecord.set(key, devices, jitter(REDIS_TTL));
        return devices;
    });
};

export const fetchCachedDeviceBasic = async (id: string) => {
    const revision = await getCacheRevision(DEVICES_REVISION_KEY);
    const devices = await loadDeviceMetadata(revision);
    const device = devices.find((item) => item.id === id);
    if (device) return device;

    // The list is capped, so a valid device can be absent from it.
    const key = DEVICE_BASIC_KEY(id, revision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as Awaited<ReturnType<typeof findDeviceBasic>>;

    return singleFlight(key, async () => {
        const basic = await findDeviceBasic(id);
        if (basic) await redisRecord.set(key, basic, jitter(REDIS_TTL));
        return basic;
    });
};
