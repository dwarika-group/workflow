import { getRecord, putRecord } from 'services/indexedDb';
import { LEGACY_SEMIANNUAL_FREQUENCY, SEMIANNUAL_FREQUENCY } from 'utils/storedFrequency';
import type { IndexedDbStore } from 'services/indexedDb';
import type { PerformanceResult } from 'features/performance/shared/service/PerformanceService';

const ANALYZE_STORE: IndexedDbStore = 'DataPerformanceAnalyze';

interface AnalyzeRecord extends PerformanceResult {
    id: string;
    created_at: number;
    updated_at: number;
}

export const analyzeKey = (employeeId: string, range: string, date: string): string =>
    `${employeeId}:daily-attendance-grade:${range}:${date}`;

export async function getCachedAnalyze(
    ownerId: string,
    employeeId: string,
    range: string,
    date: string,
): Promise<PerformanceResult | undefined> {
    const record =
        (await getRecord<AnalyzeRecord>(ownerId, ANALYZE_STORE, analyzeKey(employeeId, range, date))) ??
        (range === SEMIANNUAL_FREQUENCY
            ? await getRecord<AnalyzeRecord>(
                  ownerId,
                  ANALYZE_STORE,
                  analyzeKey(employeeId, LEGACY_SEMIANNUAL_FREQUENCY, date),
              )
            : undefined);
    if (!record?.grade || !record.received || !record.delegated) return undefined;
    const { id: _id, created_at: _createdAt, updated_at: _updatedAt, ...result } = record;
    return result;
}

export async function cacheAnalyze(
    ownerId: string,
    employeeId: string,
    range: string,
    date: string,
    result: PerformanceResult,
): Promise<void> {
    await putRecord<AnalyzeRecord>(ownerId, ANALYZE_STORE, {
        id: analyzeKey(employeeId, range, date),
        ...result,
    });
}
