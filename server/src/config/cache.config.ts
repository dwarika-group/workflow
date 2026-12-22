import Redis from 'ioredis';
import logger from 'util/logger.util';
import { REDIS_DB, REDIS_HOST, REDIS_PORT, REDIS_TTL } from './env.config';
import { redisOptions } from './connection.config';

export const redis = new Redis({
    ...redisOptions(),
    retryStrategy: (times) => Math.min(times * 100, 3000),
    maxRetriesPerRequest: null,
});

redis.on('error', (err) => logger.error(`❌ Redis Error: ${err.message}`));
redis.on('close', () => logger.warn('Redis Closed.'));
redis.on('reconnecting', () => logger.info('Redis Reconnecting.'));

export const connectRedis = async (): Promise<void> => {
    try {
        await redis.ping();
        logger.info(`✅ Redis Ready: ${REDIS_HOST}:${REDIS_PORT} db=${REDIS_DB}`);
    } catch (error) {
        logger.error(`❌ Redis Error: ${(error as Error).message}`);
        process.exit(1);
    }
};

export const jitter = (ttl: number, spread = 60): number => ttl + Math.floor(Math.random() * spread);

export const scanKeys = (pattern: string): Promise<string[]> =>
    new Promise((resolve, reject) => {
        const keys: string[] = [];
        const stream = redis.scanStream({ match: pattern, count: 100 });
        stream.on('data', (batch: string[]) => keys.push(...batch));
        stream.on('end', () => resolve(keys));
        stream.on('error', reject);
    });

const inFlight = new Map<string, Promise<unknown>>();
export const singleFlight = <T>(key: string, fn: () => Promise<T>): Promise<T> => {
    if (inFlight.has(key)) return inFlight.get(key) as Promise<T>;
    const p = fn().finally(() => inFlight.delete(key));
    inFlight.set(key, p);
    return p;
};

export const dropByPattern = async (pattern: string): Promise<void> => {
    const keys = await scanKeys(pattern);
    if (keys.length > 0) await redis.del(...keys);
};

export const dropKeys = async (keys: string[]): Promise<void> => {
    if (keys.length > 0) await redis.del(...keys);
};
