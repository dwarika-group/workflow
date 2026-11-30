import { redis } from './cache.config';

interface RedisRecord {
    id: string;
    data: unknown;
    created_at: string;
    updated_at: string;
}

export const encodeRedisRecord = (key: string, data: unknown): string => {
    const timestamp = new Date().toISOString();
    const record: RedisRecord = { id: key, data, created_at: timestamp, updated_at: timestamp };
    return JSON.stringify(record);
};

const decodeRedisRecord = (key: string, raw: string | null): string | null => {
    if (raw === null) return null;
    const record = JSON.parse(raw) as Partial<RedisRecord> | null;
    if (
        record &&
        record.id === key &&
        typeof record.created_at === 'string' &&
        typeof record.updated_at === 'string' &&
        Object.hasOwn(record, 'data')
    ) {
        return JSON.stringify(record.data);
    }
    return raw;
};

export const redisRecord = {
    get: async (key: string) => decodeRedisRecord(key, await redis.get(key)),
    getdel: async (key: string) => decodeRedisRecord(key, await redis.getdel(key)),
    mget: async (...keys: string[]) =>
        (await redis.mget(...keys)).map((value, index) => decodeRedisRecord(keys[index]!, value)),
    set: (key: string, data: unknown, ttl: number, nx?: 'NX') => {
        const record = encodeRedisRecord(key, data);
        return nx ? redis.set(key, record, 'EX', ttl, nx) : redis.set(key, record, 'EX', ttl);
    },
};
