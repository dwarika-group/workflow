import path from 'path';
import dotenv from 'dotenv';
import Redis from 'ioredis';

export const MOVED_PREFIXES = [
    { from: 'refresh:', to: 'v1:authenticate:token:refresh:' },
    { from: 'blacklist:', to: 'v1:authenticate:token:blacklist:' },
];

const BATCH = 500;

interface KeyStore {
    scan(cursor: string, match: 'MATCH', pattern: string, count: 'COUNT', size: number): Promise<[string, string[]]>;
    copy(source: string, destination: string): Promise<number>;
    unlink(...keys: string[]): Promise<number>;
}

export const moveAuthKeys = async (
    redis: KeyStore,
    deleteLegacy: boolean,
): Promise<{ copied: number; deleted: number }> => {
    let copied = 0;
    let deleted = 0;
    for (const { from, to } of MOVED_PREFIXES) {
        let cursor = '0';
        do {
            const [next, keys] = await redis.scan(cursor, 'MATCH', `${from}*`, 'COUNT', BATCH);
            cursor = next;
            for (const key of keys) copied += await redis.copy(key, `${to}${key.slice(from.length)}`);
            if (deleteLegacy && keys.length > 0) deleted += await redis.unlink(...keys);
        } while (cursor !== '0');
    }
    return { copied, deleted };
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
        const deleteLegacy = process.argv.includes('--delete-legacy');
        const { copied, deleted } = await moveAuthKeys(redis, deleteLegacy);
        console.info(`Login token keys: ${copied} copied, ${deleted} old keys deleted`);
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
