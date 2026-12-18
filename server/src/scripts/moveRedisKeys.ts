import path from 'path';
import dotenv from 'dotenv';
import Redis from 'ioredis';

export const MERGED_QUEUE = { from: 'storage:deletions:queue', to: 'v1:storage:deletions:queue' };
export const MERGED_HASHES = [
    { from: 'storage:deletions:jobs', to: 'v1:storage:deletions:jobs' },
    { from: 'storage:deletions:failures', to: 'v1:storage:deletions:failures' },
];

const MERGE_QUEUE = `
local moved = redis.call('ZCARD', KEYS[1])
if moved > 0 then redis.call('ZUNIONSTORE', KEYS[2], 2, KEYS[2], KEYS[1], 'AGGREGATE', 'MIN') end
if ARGV[1] == '1' then redis.call('DEL', KEYS[1]) end
return moved`;

const MERGE_HASH = `
local fields = redis.call('HGETALL', KEYS[1])
for i = 1, #fields, 2 do redis.call('HSETNX', KEYS[2], fields[i], fields[i + 1]) end
if ARGV[1] == '1' then redis.call('DEL', KEYS[1]) end
return #fields / 2`;

interface KeyStore {
    eval(script: string, keys: number, ...args: (string | number)[]): Promise<unknown>;
}

export const moveRedisKeys = async (redis: KeyStore, deleteLegacy: boolean): Promise<{ queued: number }> => {
    const flag = deleteLegacy ? '1' : '0';
    const queued = Number(await redis.eval(MERGE_QUEUE, 2, MERGED_QUEUE.from, MERGED_QUEUE.to, flag));
    for (const { from, to } of MERGED_HASHES) await redis.eval(MERGE_HASH, 2, from, to, flag);
    return { queued };
};

const run = async (): Promise<void> => {
    if (process.env.NODE_ENV !== 'production') {
        dotenv.config({ path: path.join(__dirname, '../../.env'), quiet: true });
    }
    const redis = new Redis({
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT as string, 10),
        password: process.env.REDIS_PASSWORD || undefined,
        db: parseInt(process.env.REDIS_DB as string, 10),
        ...(process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
        maxRetriesPerRequest: 3,
    });
    try {
        const { queued } = await moveRedisKeys(redis, process.argv.includes('--delete-legacy'));
        console.info(`Redis keys: ${queued} file deletions merged`);
    } finally {
        redis.disconnect();
    }
};

if (typeof require !== 'undefined' && require.main === module) {
    run().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    });
}
