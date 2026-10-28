import { createEntityCache } from 'services/entityCache';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';

type BroadcastRecord = BroadcastItemData & { created_at: number; updated_at: number };

const broadcastCache = createEntityCache<BroadcastItemData, BroadcastRecord>({
    store: 'DataBroadcasts',
    toRecord: (broadcast) => broadcast,
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, ...broadcast }) => broadcast,
});

export const getCachedBroadcasts = broadcastCache.getAll;
export const cacheBroadcasts = broadcastCache.cacheAll;
export const cacheBroadcast = broadcastCache.cacheOne;
export const removeCachedBroadcast = broadcastCache.remove;
export const reconcileCachedBroadcasts = broadcastCache.reconcile;
