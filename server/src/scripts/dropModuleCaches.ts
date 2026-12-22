import path from 'path';
import dotenv from 'dotenv';
import Redis from 'ioredis';
import { redisOptions } from '../config/connection.config';

export const DROP_MARKER = 'release:cache-drop:2026-12-17-file-structure';
export const DROPPED_PREFIXES = ['checklists:', 'chainlists:', 'pipelines:', 'employees:'];
export const KEPT_PREFIXES = ['employees:interaction:'];

const BATCH = 500;

interface CacheStore {
    exists(key: string): Promise<number>;
    set(key: string, value: string): Promise<unknown>;
    scan(cursor: string, match: 'MATCH', pattern: string, count: 'COUNT', size: number): Promise<[string, string[]]>;
    unlink(...keys: string[]): Promise<number>;
}

export const dropModuleCaches = async (redis: CacheStore): Promise<number | null> => {
    if (await redis.exists(DROP_MARKER)) return null;
    let dropped = 0;
    for (const prefix of DROPPED_PREFIXES) {
        let cursor = '0';
        do {
            const [next, keys] = await redis.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', BATCH);
            cursor = next;
            const removable = keys.filter((key) => !KEPT_PREFIXES.some((kept) => key.startsWith(kept)));
            if (removable.length > 0) dropped += await redis.unlink(...removable);
        } while (cursor !== '0');
    }
    await redis.set(DROP_MARKER, new Date().toISOString());
    return dropped;
};

const run = async (): Promise<void> => {
    if (process.env.NODE_ENV !== 'production') {
        dotenv.config({ path: path.join(__dirname, '../../.env'), quiet: true });
    }
    const redis = new Redis({ ...redisOptions(), maxRetriesPerRequest: 3 });
    try {
        const dropped = await dropModuleCaches(redis);
        console.info(
            dropped === null
                ? 'Module caches: already dropped for this release, nothing to do'
                : `Module caches: ${dropped} keys dropped (${DROPPED_PREFIXES.join(', ')})`,
        );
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
