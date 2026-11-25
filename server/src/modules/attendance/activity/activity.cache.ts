import { redis, jitter, REDIS_TTL } from 'config/cache.config';
import { findLatestEmployeeActivities } from './activity.model';

const activityKey = (employeeId: string) => `employees:activity:${employeeId}`;

interface ActivitySnapshot {
    activityAt?: number;
    createdAt?: number;
}

const updateLatestScript = `
local cached = redis.call('GET', KEYS[1])
local latest = cached and cjson.decode(cached).activityAt
local incoming = tonumber(ARGV[1])
if latest and latest >= incoming then
    return latest
end
redis.call('SET', KEYS[1], cjson.encode({ activityAt = incoming }), 'EX', ARGV[2])
return incoming
`;

export const cacheLatestActivity = async (employeeId: string, createdAt: Date): Promise<Date> => {
    const latest = await redis.eval(
        updateLatestScript,
        1,
        activityKey(employeeId),
        createdAt.getTime(),
        jitter(REDIS_TTL),
    );
    return new Date(latest as number);
};

export const loadActivitySnapshots = async (ids: string[]): Promise<Map<string, ActivitySnapshot>> => {
    if (ids.length === 0) return new Map();

    const values = await redis.mget(...ids.map(activityKey));
    const snapshots = new Map<string, ActivitySnapshot>();
    const missingIds = ids.filter((id, index) => {
        const value = values[index];
        if (value) snapshots.set(id, JSON.parse(value) as ActivitySnapshot);
        return !value;
    });
    if (missingIds.length === 0) return snapshots;

    const rows = await findLatestEmployeeActivities(missingIds);
    await Promise.all(
        rows.map(async ({ id, created_at, activities }) => {
            const activity = activities[0];
            if (activity) {
                const latest = await cacheLatestActivity(id, activity.created_at);
                snapshots.set(id, { activityAt: latest.getTime() });
                return;
            }
            const snapshot = { createdAt: created_at?.getTime() };
            const key = activityKey(id);
            const written = await redis.set(key, JSON.stringify(snapshot), 'EX', jitter(REDIS_TTL), 'NX');
            const newer = written ? null : await redis.get(key);
            snapshots.set(id, newer ? (JSON.parse(newer) as ActivitySnapshot) : snapshot);
        }),
    );
    return snapshots;
};
