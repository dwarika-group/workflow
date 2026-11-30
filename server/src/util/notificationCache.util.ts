import { redisRecord } from 'config/redisRecord.config';
import { getCacheRevision, jitter, redis, singleFlight } from 'config/cache.config';

const NOTIFICATION_CACHE_TTL = 24 * 60 * 60;

export const cachedNotificationCheck = async <T>(
    key: string,
    revisions: string[],
    load: () => Promise<T>,
): Promise<T> => {
    const versions = await Promise.all(revisions.map((revision) => getCacheRevision(revision, NOTIFICATION_CACHE_TTL)));
    const cacheKey = [key, ...versions].join(':');
    return singleFlight(cacheKey, async () => {
        const cached = await redisRecord.get(cacheKey);
        if (cached !== null) return JSON.parse(cached) as T;

        const value = await load();
        await redisRecord.set(cacheKey, value, jitter(NOTIFICATION_CACHE_TTL));
        return value;
    });
};
