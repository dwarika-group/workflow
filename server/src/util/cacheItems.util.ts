import { redisRecord } from 'config/redisRecord.config';
import { dropKeys, jitter } from 'config/cache.config';
import { dropCached, settleCached, trackCached } from './cacheBuild.util';
import { REDIS_TTL } from 'config/env.config';

type ItemKey = (id: string) => string;
type Identified = { id: string };

export const writeCachedItems = async <Row extends Identified, Shaped>(
    itemKey: ItemKey,
    rows: readonly Row[],
    shape: (row: Row) => Shaped,
    ttl = REDIS_TTL,
): Promise<Shaped[]> => {
    const shaped = rows.map(shape);
    await Promise.all(rows.map(({ id }, index) => redisRecord.set(itemKey(id), shaped[index], jitter(ttl))));
    return shaped;
};

export const storeCachedItems = async <Row extends Identified, Shaped>(
    itemKey: ItemKey,
    rows: readonly Row[],
    shape: (row: Row) => Shaped,
    ttl = REDIS_TTL,
): Promise<Shaped[]> => {
    await settleCached(rows.map(({ id }) => itemKey(id)));
    return writeCachedItems(itemKey, rows, shape, ttl);
};

export const refreshCachedItems = async <Row extends Identified, Shaped>(
    itemKey: ItemKey,
    ids: readonly string[],
    fetchByIds: (ids: string[]) => Promise<Row[]>,
    shape: (row: Row) => Shaped,
    ttl = REDIS_TTL,
): Promise<Shaped[]> => {
    if (!ids.length) return [];
    await settleCached(ids.map(itemKey));
    const rows = await fetchByIds([...ids]);
    const found = new Set(rows.map(({ id }) => id));
    const [shaped] = await Promise.all([
        writeCachedItems(itemKey, rows, shape, ttl),
        dropKeys(ids.filter((id) => !found.has(id)).map(itemKey)),
    ]);
    return shaped;
};

export const readCachedItems = async <Row extends Identified, Shaped>(
    itemKey: ItemKey,
    ids: readonly string[],
    fetchByIds: (ids: string[]) => Promise<Row[]>,
    shape: (row: Row) => Shaped,
    ttl = REDIS_TTL,
): Promise<Map<string, Shaped>> => {
    const byId = new Map<string, Shaped>();
    if (!ids.length) return byId;
    const cached = await redisRecord.mget(...ids.map(itemKey));
    cached.forEach((value, index) => {
        if (value !== null) byId.set(ids[index]!, JSON.parse(value) as Shaped);
    });
    const missingIds = [...new Set(ids.filter((id) => !byId.has(id)))];
    if (missingIds.length) {
        const load = (async () => {
            const rows = await fetchByIds(missingIds);
            const shaped = await writeCachedItems(itemKey, rows, shape, ttl);
            return rows.map(({ id }, index) => [id, shaped[index]!] as const);
        })();
        trackCached(missingIds.map(itemKey), load);
        for (const [id, item] of await load) byId.set(id, item);
    }
    return byId;
};

export const pickCachedItems = <Shaped>(ids: readonly string[], byId: Map<string, Shaped>): Shaped[] =>
    ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));

export const dropCachedItems = (itemKey: ItemKey, ids: readonly string[]): Promise<void> =>
    dropCached(ids.map(itemKey));
