import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { refreshCachedItems, storeCachedItems } from 'util/cacheItems.util';
import {
    BROADCAST_ITEM_KEY,
    BROADCAST_ORDERS,
    BROADCAST_TABS,
    BROADCASTS_LIST_KEY,
    BROADCASTS_SCHEDULE_KEY,
    BROADCASTS_SEARCH_PATTERN,
} from './broadcasts.constants';
import { findByIds, type BroadcastRow } from './broadcasts.model';
import { shapeBroadcast } from './broadcasts.view';

export const cacheBroadcast = (row: BroadcastRow) => storeCachedItems(BROADCAST_ITEM_KEY, [row], shapeBroadcast);

export const invalidateBroadcastSearches = (): Promise<void> => dropCachedPattern(BROADCASTS_SEARCH_PATTERN);

export const invalidateBroadcastSchedule = (): Promise<void> => dropCached([BROADCASTS_SCHEDULE_KEY]);

export const invalidateBroadcastLists = (): Promise<void> =>
    dropCached([
        ...BROADCAST_TABS.flatMap((tab) => BROADCAST_ORDERS.map((order) => BROADCASTS_LIST_KEY(tab, order))),
        BROADCASTS_SCHEDULE_KEY,
    ]).then(invalidateBroadcastSearches);

export const refreshBroadcastCache = async (id: string): Promise<void> => {
    await refreshCachedItems(BROADCAST_ITEM_KEY, [id], findByIds, shapeBroadcast);
};
