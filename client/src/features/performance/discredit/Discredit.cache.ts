import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { DiscreditItem } from 'features/performance/shared/service/PerformanceService';

export const DISCREDITS_STORE: IndexedDbStore = 'ListPerformanceDiscredits';

export const updateDiscredits = (ownerId: string, update: (discredits: DiscreditItem[]) => DiscreditItem[]) =>
    updateStoredList<DiscreditItem>(ownerId, DISCREDITS_STORE, update);
