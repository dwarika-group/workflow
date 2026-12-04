import { getRecord, putRecord } from 'services/indexedDb';
import type { DisputeItem } from 'features/performance/shared/service/PerformanceService';

const STORE = 'DataPerformanceDisputes';

interface DisputesRecord {
    id: string;
    disputes: DisputeItem[];
    created_at: number;
    updated_at: number;
}

export const getCachedDisputes = async (ownerId: string, key: string) => {
    const items = (await getRecord<DisputesRecord>(ownerId, STORE, key))?.disputes;
    return items?.every((item) => 'step_number' in item) ? items : undefined;
};

export const cacheDisputes = (ownerId: string, key: string, disputes: DisputeItem[]) =>
    putRecord<DisputesRecord>(ownerId, STORE, { id: key, disputes });
