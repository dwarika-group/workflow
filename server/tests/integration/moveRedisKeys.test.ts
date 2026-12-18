import { afterAll, afterEach, describe, expect, it } from 'vitest';
import Redis from 'ioredis';
import { moveRedisKeys } from '../../src/scripts/moveRedisKeys';

const redis = new Redis({
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT as string, 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: 15,
});

afterEach(async () => {
    await redis.flushdb();
});
afterAll(() => redis.disconnect());

describe('moving Redis keys to the v1 names', () => {
    it('merges the file deletion queue into jobs the new code already queued', async () => {
        await redis.zadd('storage:deletions:queue', 100, 'a', 300, 'b');
        await redis.hset('storage:deletions:jobs', { a: 'old-a', b: 'old-b' });
        await redis.hset('storage:deletions:failures', { a: '2' });
        await redis.zadd('v1:storage:deletions:queue', 200, 'b', 400, 'c');
        await redis.hset('v1:storage:deletions:jobs', { b: 'new-b', c: 'new-c' });

        expect(await moveRedisKeys(redis, false)).toMatchObject({ queued: 2 });
        expect(await redis.zrange('v1:storage:deletions:queue', 0, -1, 'WITHSCORES')).toEqual([
            'a',
            '100',
            'b',
            '200',
            'c',
            '400',
        ]);
        expect(await redis.hgetall('v1:storage:deletions:jobs')).toEqual({ a: 'old-a', b: 'new-b', c: 'new-c' });
        expect(await redis.hgetall('v1:storage:deletions:failures')).toEqual({ a: '2' });
        expect(await redis.exists('storage:deletions:queue', 'storage:deletions:jobs')).toBe(2);
    });

    it('merges deletions queued after the first run and deletes the old keys on the clean run', async () => {
        await redis.zadd('storage:deletions:queue', 100, 'first');
        await moveRedisKeys(redis, false);
        await redis.zadd('storage:deletions:queue', 200, 'late');
        await redis.hset('storage:deletions:jobs', { late: 'job' });

        expect(await moveRedisKeys(redis, true)).toEqual({ queued: 2 });
        expect(await redis.zrange('v1:storage:deletions:queue', 0, -1)).toEqual(['first', 'late']);
        expect(await redis.hget('v1:storage:deletions:jobs', 'late')).toBe('job');
        expect(await redis.exists('storage:deletions:queue', 'storage:deletions:jobs')).toBe(0);
        expect(await moveRedisKeys(redis, true)).toEqual({ queued: 0 });
    });
});
