import { dropByPattern, dropKeys, jitter } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { REDIS_TTL } from 'config/env.config';

const building = new Map<string, Promise<unknown>>();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const globMatcher = (pattern: string) => new RegExp(`^${pattern.split('*').map(escapeRegExp).join('.*')}$`);

export const trackCached = (keys: readonly string[], build: Promise<unknown>): void => {
    for (const key of keys) building.set(key, build);
    build
        .catch(() => {})
        .finally(() => {
            for (const key of keys) if (building.get(key) === build) building.delete(key);
        });
};

export const buildCached = <T>(
    key: string,
    load: () => Promise<T>,
    ttl = REDIS_TTL,
    shouldStore: (value: T) => boolean = () => true,
): Promise<T> => {
    const pending = building.get(key) as Promise<T> | undefined;
    if (pending) return pending;
    const build = (async () => {
        const value = await load();
        if (shouldStore(value)) await redisRecord.set(key, value, jitter(ttl));
        return value;
    })();
    trackCached([key], build);
    return build;
};

export const readCached = async <T>(
    key: string,
    load: () => Promise<T>,
    ttl = REDIS_TTL,
    shouldStore?: (value: T) => boolean,
): Promise<T> => {
    const cached = await redisRecord.get(key);
    return cached !== null ? (JSON.parse(cached) as T) : buildCached(key, load, ttl, shouldStore);
};

const pendingBuilds = (match: (key: string) => boolean) =>
    [...new Set([...building].filter(([key]) => match(key)).map(([, build]) => build))].map((build) =>
        build.catch(() => {}),
    );

export const settleCached = async (keys: readonly string[]): Promise<void> => {
    const wanted = new Set(keys);
    await Promise.all(pendingBuilds((key) => wanted.has(key)));
};

export const storeCached = async (key: string, value: unknown, ttl = REDIS_TTL): Promise<void> => {
    await settleCached([key]);
    await redisRecord.set(key, value, jitter(ttl));
};

export const dropCached = async (keys: readonly string[]): Promise<void> => {
    if (!keys.length) return;
    await dropKeys([...keys]);
    const wanted = new Set(keys);
    const pending = pendingBuilds((key) => wanted.has(key));
    if (!pending.length) return;
    await Promise.all(pending);
    await dropKeys([...keys]);
};

export const dropCachedPattern = async (pattern: string): Promise<void> => {
    await dropByPattern(pattern);
    const matches = globMatcher(pattern);
    const pending = pendingBuilds((key) => matches.test(key));
    if (!pending.length) return;
    await Promise.all(pending);
    await dropByPattern(pattern);
};
