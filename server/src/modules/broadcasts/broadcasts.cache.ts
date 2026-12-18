import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL } from 'config/cache.config';
import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import {
    BROADCAST_ITEM_KEY,
    BROADCAST_ORDERS,
    BROADCASTS_LIST_KEY,
    BROADCASTS_SCHEDULE_KEY,
    BROADCASTS_SEARCH_PATTERN,
} from './broadcasts.constants';
import { findByIds, type BroadcastRow } from './broadcasts.model';
import { shapeBroadcast } from './broadcasts.view';

export const cacheBroadcast = (row: BroadcastRow) =>
    redisRecord.set(BROADCAST_ITEM_KEY(row.id), shapeBroadcast(row), jitter(REDIS_TTL));

export const invalidateBroadcastSearches = (): Promise<void> => dropCachedPattern(BROADCASTS_SEARCH_PATTERN);

export const invalidateBroadcastSchedule = (): Promise<void> => dropCached([BROADCASTS_SCHEDULE_KEY]);

export const invalidateBroadcastLists = (): Promise<void> =>
    dropCached([...BROADCAST_ORDERS.map(BROADCASTS_LIST_KEY), BROADCASTS_SCHEDULE_KEY]).then(
        invalidateBroadcastSearches,
    );

export const refreshBroadcastCache = async (id: string): Promise<void> => {
    await dropCached([BROADCAST_ITEM_KEY(id)]);
    const [row] = await findByIds([id]);
    if (row) await cacheBroadcast(row);
};
