import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { StorageTabId } from './StorageLayout.model';

export const STORAGE_STORE: Record<StorageTabId, IndexedDbStore> = {
    OWNED: 'ListStorageOwned',
    RECEIVED: 'ListStorageReceived',
};

export const updateStorageFiles = (
    ownerId: string,
    tab: StorageTabId,
    update: (files: StorageItemData[]) => StorageItemData[],
) => updateStoredList<StorageItemData>(ownerId, STORAGE_STORE[tab], update);
