import { prisma } from 'config/database.config';
import { jitter } from 'config/cache.config';
import { REDIS_TTL } from 'config/env.config';
import { redisRecord } from 'config/redisRecord.config';
import { isDeviceConnected } from 'core/socket';
import { presenceActivity, type PresenceActivity } from 'util/activity.util';
import { DEVICE_ACTIVITY_KEY, DEVICE_ROOM } from './devices.constants';
import { emitDeviceEvent } from './devices.socket';

interface DeviceActivitySnapshot {
    activityAt?: number;
}

const loadDeviceActivity = async (ids: readonly string[]): Promise<Map<string, number | undefined>> => {
    const activity = new Map<string, number | undefined>();
    if (!ids.length) return activity;
    const values = await redisRecord.mget(...ids.map(DEVICE_ACTIVITY_KEY));
    const missingIds = ids.filter((id, index) => {
        const value = values[index];
        if (value) activity.set(id, (JSON.parse(value) as DeviceActivitySnapshot).activityAt);
        return !value;
    });
    if (!missingIds.length) return activity;
    const rows = await prisma.attendance.groupBy({
        by: ['device_id'],
        where: { device_id: { in: missingIds } },
        _max: { created_at: true },
    });
    const latest = new Map(rows.map(({ device_id, _max }) => [device_id, _max.created_at?.getTime()]));
    await Promise.all(
        missingIds.map(async (id) => {
            const key = DEVICE_ACTIVITY_KEY(id);
            const snapshot: DeviceActivitySnapshot = { activityAt: latest.get(id) };
            const written = await redisRecord.set(key, snapshot, jitter(REDIS_TTL), 'NX');
            const newer = written ? null : await redisRecord.get(key);
            activity.set(id, newer ? (JSON.parse(newer) as DeviceActivitySnapshot).activityAt : snapshot.activityAt);
        }),
    );
    return activity;
};

export const withDeviceActivity = async <T extends { id: string }>(
    devices: readonly T[],
): Promise<(T & { activity: PresenceActivity })[]> => {
    const activity = await loadDeviceActivity(devices.map(({ id }) => id));
    const now = Date.now();
    return devices.map((device) => ({
        ...device,
        activity: presenceActivity(activity.get(device.id), isDeviceConnected(DEVICE_ROOM(device.id)), now),
    }));
};

export const publishDevicePresence = async (deviceId: string): Promise<void> => {
    const [device] = await withDeviceActivity([{ id: deviceId }]);
    await emitDeviceEvent('attendance:device:activity', { devices: [device!] });
};

export const recordDeviceActivity = async (deviceId: string, at: Date): Promise<void> => {
    await redisRecord.set(DEVICE_ACTIVITY_KEY(deviceId), { activityAt: at.getTime() }, jitter(REDIS_TTL));
    await publishDevicePresence(deviceId);
};
