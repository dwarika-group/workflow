import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';

export const BROADCASTS_STORE: IndexedDbStore = 'ListBroadcasts';

export const updateBroadcasts = (ownerId: string, update: (broadcasts: BroadcastItemData[]) => BroadcastItemData[]) =>
    updateStoredList<BroadcastItemData>(ownerId, BROADCASTS_STORE, update);
