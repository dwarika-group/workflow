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

export const BASE_DISCREDIT_ORDER = 'NEWEST';

const bucketKey = (employeeId: string, query: string, order: string, year: number | null): string =>
    `${employeeId}:${query.trim().toLowerCase()}:${order}:${year ?? ''}`;

export const baseDiscreditKey = (employeeId: string): string => bucketKey(employeeId, '', BASE_DISCREDIT_ORDER, null);

export async function getCachedDiscredits(
    ownerId: string,
    employeeId: string,
    query: string,
    order: string,
    year: number | null,
): Promise<DiscreditItem[] | undefined> {
    const record = await getRecord<DiscreditBucketRecord>(
        ownerId,
        DISCREDITS_STORE,
        bucketKey(employeeId, query, order, year),
    );
    return record?.rows;
}

export async function cacheDiscredits(
    ownerId: string,
    employeeId: string,
    query: string,
    order: string,
    year: number | null,
    rows: DiscreditItem[],
): Promise<void> {
    await putRecord<DiscreditBucketRecord>(ownerId, DISCREDITS_STORE, {
        id: bucketKey(employeeId, query, order, year),
        rows,
    });
}

export async function getCachedBaseDiscredits(
    ownerId: string,
    employeeId: string,
): Promise<DiscreditItem[] | undefined> {
    const record = await getRecord<DiscreditBucketRecord>(ownerId, DISCREDITS_STORE, baseDiscreditKey(employeeId));
    return record?.rows;
}

export async function cacheBaseDiscredits(ownerId: string, employeeId: string, rows: DiscreditItem[]): Promise<void> {
    await putRecord<DiscreditBucketRecord>(ownerId, DISCREDITS_STORE, {
        id: baseDiscreditKey(employeeId),
        rows,
    });
}
