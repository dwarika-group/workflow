import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL } from 'config/cache.config';
import { dropCached } from 'util/cacheBuild.util';

export const storeCachedItems = async <Row extends { id: string }, Shaped>(
    itemKey: (id: string) => string,
    rows: readonly Row[],
    shape: (row: Row) => Shaped,
): Promise<Shaped[]> => {
    const shaped = rows.map(shape);
    await dropCached(rows.map(({ id }) => itemKey(id)));
    await Promise.all(rows.map(({ id }, index) => redisRecord.set(itemKey(id), shaped[index], jitter(REDIS_TTL))));
    return shaped;
};

export const dropCachedItems = (itemKey: (id: string) => string, ids: readonly string[]): Promise<void> =>
    dropCached(ids.map(itemKey));
