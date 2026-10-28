import { createEntityCache } from 'services/entityCache';
import type { PipelineRepeatingData } from './RepeatingItem.types';

type RepeatingRecord = PipelineRepeatingData & { created_at: number; updated_at: number };

const repeatingCache = createEntityCache<PipelineRepeatingData, RepeatingRecord>({
    store: 'DataPipelineRepeating',
    toRecord: (item) => item,
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, ...rest }) => rest,
});

export const getCachedRepeating = repeatingCache.getAll;
export const cacheRepeatingItems = repeatingCache.cacheAll;
export const cacheRepeatingItem = repeatingCache.cacheOne;
export const removeCachedRepeating = repeatingCache.remove;
export const reconcileCachedRepeating = repeatingCache.reconcile;
