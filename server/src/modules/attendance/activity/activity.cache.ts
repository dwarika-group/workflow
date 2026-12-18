import { encodeRedisRecord, redisRecord } from 'config/redisRecord.config';
import { redis, jitter, REDIS_TTL } from 'config/cache.config';
import { findLatestEmployeeActivities } from './activity.model';

const interactionKey = (employeeId: string) => `v1:attendance:interaction:item:${employeeId}`;
const INTERACTION_INTERVAL_MS = 120_000;
const PRESENCE_TTL = Math.max(REDIS_TTL, 15 * 60);
const activityKey = (employeeId: string) => `v1:attendance:activity:item:${employeeId}`;

interface ActivitySnapshot {
    activityAt?: number;
    createdAt?: number;
    interactionAt?: number;
}

const updateLatestScript = `
local cached = redis.call('GET', KEYS[1])
local decoded = cached and cjson.decode(cached)
local snapshot = decoded and decoded.data
local latest = snapshot and snapshot.activityAt
local incoming = tonumber(ARGV[1])
if latest and latest + tonumber(ARGV[4]) >= incoming then
    return latest
end
redis.call('SET', KEYS[1], ARGV[3], 'EX', ARGV[2])
return incoming
`;

export const cacheLatestActivity = async (employeeId: string, createdAt: Date): Promise<Date> => {
    const key = activityKey(employeeId);
    const activityAt = createdAt.getTime();
    const latest = await redis.eval(
        updateLatestScript,
        1,
        key,
        activityAt,
        jitter(PRESENCE_TTL),
        encodeRedisRecord(key, { activityAt }),
        0,
    );
    return new Date(latest as number);
};

export const readRecentActivity = async (employeeId: string): Promise<number | undefined> => {
    const value = await redisRecord.get(activityKey(employeeId));
    return value ? (JSON.parse(value) as ActivitySnapshot).activityAt : undefined;
};

export const cacheInteraction = async (employeeId: string, now: number, force = false): Promise<boolean> => {
    const key = interactionKey(employeeId);
    const latest = await redis.eval(
        updateLatestScript,
        1,
        key,
        now,
        PRESENCE_TTL,
        encodeRedisRecord(key, { activityAt: now }),
        force ? 0 : INTERACTION_INTERVAL_MS,
    );
    return latest === now;
};

export const readInteraction = async (employeeId: string): Promise<number | undefined> => {
    const value = await redisRecord.get(interactionKey(employeeId));
    return value ? (JSON.parse(value) as ActivitySnapshot).activityAt : undefined;
};

const loadApiActivitySnapshots = async (ids: string[]): Promise<Map<string, ActivitySnapshot>> => {
    if (ids.length === 0) return new Map();

    const values = await redisRecord.mget(...ids.map(activityKey));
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
            const written = await redisRecord.set(key, snapshot, jitter(REDIS_TTL), 'NX');
            const newer = written ? null : await redisRecord.get(key);
            snapshots.set(id, newer ? (JSON.parse(newer) as ActivitySnapshot) : snapshot);
        }),
    );
    return snapshots;
};

export const loadActivitySnapshots = async (ids: string[]): Promise<Map<string, ActivitySnapshot>> => {
    if (ids.length === 0) return new Map();
    const [snapshots, interactions] = await Promise.all([
        loadApiActivitySnapshots(ids),
        redisRecord.mget(...ids.map(interactionKey)),
    ]);
    interactions.forEach((value, index) => {
        if (!value) return;
        const id = ids[index]!;
        snapshots.set(id, { ...snapshots.get(id), interactionAt: (JSON.parse(value) as ActivitySnapshot).activityAt });
    });
    return snapshots;
};
