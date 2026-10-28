import { getAllRecords, mergeRecords, deleteRecords, reconcileRecords } from './indexedDb';
import type { IndexedDbStore } from './indexedDb';

interface EntityCacheConfig<
    T extends { id: string },
    StoredRecord extends { id: string; created_at: number; updated_at: number },
> {
    store: IndexedDbStore;
    toRecord: (item: Partial<T> & { id: string }) => Partial<StoredRecord> & { id: string };
    fromRecord: (record: StoredRecord) => T;
    filter?: (record: StoredRecord) => boolean;
}

export function createEntityCache<
    T extends { id: string },
    StoredRecord extends { id: string; created_at: number; updated_at: number },
>(config: EntityCacheConfig<T, StoredRecord>) {
    const { store, toRecord, fromRecord, filter } = config;

    return {
        async getAll(ownerId: string): Promise<T[]> {
            const records = await getAllRecords<StoredRecord>(ownerId, store);
            return (filter ? records.filter(filter) : records).map(fromRecord);
        },
        async cacheAll(ownerId: string, items: T[]): Promise<void> {
            await mergeRecords<StoredRecord>(ownerId, store, items.map(toRecord));
        },
        async cacheOne(ownerId: string, item: Partial<T> & { id: string }): Promise<void> {
            await mergeRecords<StoredRecord>(ownerId, store, [toRecord(item)]);
        },
        async remove(ownerId: string, id: string): Promise<void> {
            await deleteRecords(ownerId, store, [id]);
        },
        async removeMany(ownerId: string, ids: string[]): Promise<void> {
            await deleteRecords(ownerId, store, ids);
        },
        async reconcile(ownerId: string, items: T[], isInScope?: (existing: StoredRecord) => boolean): Promise<void> {
            await reconcileRecords<StoredRecord>(ownerId, store, items.map(toRecord), isInScope);
        },
    };
}
