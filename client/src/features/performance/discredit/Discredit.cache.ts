import { getRecord, putRecord } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { DiscreditItem } from 'features/performance/shared/service/PerformanceService';

const DISCREDITS_STORE: IndexedDbStore = 'DataPerformanceDiscredits';

interface DiscreditBucketRecord {
    id: string;
    rows: DiscreditItem[];
    created_at: number;
    updated_at: number;
}

export const baseDiscreditKey = (deducteeId: string, order: string): string => `deductee:${deducteeId}:${order}`;

export async function getCachedBaseDiscredits(
    ownerId: string,
    deducteeId: string,
    order: string,
): Promise<DiscreditItem[] | undefined> {
    const record = await getRecord<DiscreditBucketRecord>(
        ownerId,
        DISCREDITS_STORE,
        baseDiscreditKey(deducteeId, order),
    );
    return record?.rows.filter((item) => !!item.deductor_id && !!item.deductee_id && !item.id.startsWith('temp_'));
}

export async function cacheBaseDiscredits(
    ownerId: string,
    deducteeId: string,
    order: string,
    rows: DiscreditItem[],
): Promise<void> {
    await putRecord<DiscreditBucketRecord>(ownerId, DISCREDITS_STORE, {
        id: baseDiscreditKey(deducteeId, order),
        rows: rows.filter(({ id }) => !id.startsWith('temp_')),
    });
}
