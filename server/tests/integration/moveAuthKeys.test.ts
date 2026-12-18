import { afterAll, afterEach, describe, expect, it } from 'vitest';
import Redis from 'ioredis';
import { moveAuthKeys } from '../../src/scripts/moveAuthKeys';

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

describe('moving login token keys', () => {
    it('copies refresh and blacklist keys with their expiry and keeps newer values', async () => {
        await redis.set('refresh:emp-1:dev-1', 'old-refresh', 'EX', 1000);
        await redis.set('refresh:emp-2:dev-2', 'stale-refresh', 'EX', 1000);
        await redis.set('v1:authenticate:token:refresh:emp-2:dev-2', 'new-refresh', 'EX', 2000);
        await redis.set('blacklist:hash-1', '1', 'EX', 500);
        await redis.set('perms:emp-1', 'cached');

        expect(await moveAuthKeys(redis, false)).toEqual({ copied: 2, deleted: 0 });
        expect(await redis.get('v1:authenticate:token:refresh:emp-1:dev-1')).toBe('old-refresh');
        expect(await redis.get('v1:authenticate:token:refresh:emp-2:dev-2')).toBe('new-refresh');
        expect(await redis.get('v1:authenticate:token:blacklist:hash-1')).toBe('1');
        expect(await redis.ttl('v1:authenticate:token:refresh:emp-1:dev-1')).toBeGreaterThan(990);
        expect(await redis.ttl('v1:authenticate:token:blacklist:hash-1')).toBeGreaterThan(490);
        expect(await redis.exists('refresh:emp-1:dev-1', 'blacklist:hash-1', 'perms:emp-1')).toBe(3);
        expect(await redis.exists('v1:authenticate:permissions:item:emp-1')).toBe(0);
    });

    it('copies keys created after the first run and deletes the old ones on the clean run', async () => {
        await redis.set('refresh:emp-1:dev-1', 'first', 'EX', 1000);
        await moveAuthKeys(redis, false);
        await redis.set('refresh:emp-3:dev-3', 'during-deploy', 'EX', 1000);

        expect(await moveAuthKeys(redis, true)).toEqual({ copied: 1, deleted: 2 });
        expect(await redis.get('v1:authenticate:token:refresh:emp-3:dev-3')).toBe('during-deploy');
        expect(await redis.exists('refresh:emp-1:dev-1', 'refresh:emp-3:dev-3')).toBe(0);
        expect(await moveAuthKeys(redis, true)).toEqual({ copied: 0, deleted: 0 });
    });
});
