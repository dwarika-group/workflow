import { afterAll, afterEach, describe, expect, it } from 'vitest';
import Redis from 'ioredis';
import { DROP_MARKER, dropModuleCaches } from '../../src/scripts/dropModuleCaches';

const redis = new Redis({
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT as string, 10),
    password: process.env.REDIS_PASSWORD || undefined,
    db: 15,
});

const KEYS = {
    checklist: 'checklists:tasks:v9:drop-test',
    chainlist: 'chainlists:timeline:drop-test:revision',
    pipeline: 'pipelines:blueprints:list:drop-test',
    employee: 'employees:drop-test:v7',
    interaction: 'employees:interaction:drop-test',
    otherModule: 'performance:analyze-employee:drop-test:revision',
    queue: 'storage:deletions:drop-test',
};

afterEach(async () => {
    await redis.flushdb();
});
afterAll(() => redis.disconnect());

describe('dropping module caches once', () => {
    it('drops the four modules, keeps everything else, and does nothing on the next run', async () => {
        for (const key of Object.values(KEYS)) await redis.set(key, 'cached');

        expect(await dropModuleCaches(redis)).toBe(4);
        const remaining = await Promise.all(Object.values(KEYS).map((key) => redis.exists(key)));
        expect(Object.fromEntries(Object.keys(KEYS).map((name, i) => [name, remaining[i]]))).toEqual({
            checklist: 0,
            chainlist: 0,
            pipeline: 0,
            employee: 0,
            interaction: 1,
            otherModule: 1,
            queue: 1,
        });

        await redis.set(KEYS.checklist, 'refilled');
        expect(await dropModuleCaches(redis)).toBeNull();
        expect(await redis.exists(KEYS.checklist)).toBe(1);
    });
});
