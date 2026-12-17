import { describe, it, expect, afterEach } from 'vitest';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { buildCached, dropCached, dropCachedPattern, readCached } from 'util/cacheBuild.util';

const KEY = 'v1:tests:cache-build:list:late-fill';

const deferred = <T>() => {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => (resolve = done));
    return { promise, resolve };
};

afterEach(async () => {
    await redis.del(KEY);
});

describe('cache build tracking', () => {
    it.each([
        ['key', () => dropCached([KEY])],
        ['pattern', () => dropCachedPattern('v1:tests:cache-build:*')],
    ])('drops a value filled late by a read that started before a drop by %s', async (_, drop) => {
        const load = deferred<string[]>();
        const read = buildCached(KEY, () => load.promise);
        const dropping = drop();
        load.resolve(['stale']);
        await expect(read).resolves.toEqual(['stale']);
        await dropping;
        expect(await redis.exists(KEY)).toBe(0);
        await expect(readCached(KEY, async () => ['fresh'])).resolves.toEqual(['fresh']);
    });

    it('shares one build between concurrent reads and skips values it should not store', async () => {
        let loads = 0;
        const load = async () => {
            loads += 1;
            return ['once'];
        };
        await Promise.all([readCached(KEY, load), readCached(KEY, load)]);
        expect(loads).toBe(1);
        await redis.del(KEY);
        await readCached(KEY, load, 60, () => false);
        expect(await redisRecord.get(KEY)).toBeNull();
    });
});
