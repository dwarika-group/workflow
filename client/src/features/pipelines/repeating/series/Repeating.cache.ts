import { createEntityCache } from 'services/entityCache';
import type { PipelineRepeatingData } from './RepeatingItem.types';

type RepeatingRecord = Omit<PipelineRepeatingData, 'created_at'> & {
    repeating_created_at: string;
    created_at: number;
    updated_at: number;
};

const repeatingCache = createEntityCache<PipelineRepeatingData, RepeatingRecord>({
    store: 'DataPipelineRepeating',
    toRecord: ({ created_at, ...item }) => ({ ...item, repeating_created_at: created_at }),
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, repeating_created_at, ...item }) => ({
        ...item,
        created_at: repeating_created_at,
    }),
});

export const getCachedRepeating = repeatingCache.getAll;
export const cacheRepeatingItems = repeatingCache.cacheAll;
export const cacheRepeatingItem = repeatingCache.cacheOne;
export const removeCachedRepeating = repeatingCache.remove;
export const reconcileCachedRepeating = repeatingCache.reconcile;
