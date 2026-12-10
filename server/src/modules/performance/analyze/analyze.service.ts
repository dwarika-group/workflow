import { PERFORMANCE_TIME_ZONE } from '../performance.constants';
import { redisRecord } from 'config/redisRecord.config';
import { jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { toZonedDateKey } from 'util/timezone.util';
import { invalidateDisputes } from 'modules/performance/disputes/disputes.service';
import { score } from '../performance.service';
import { REDIS_TTL, ANALYZE_KEY, ANALYZE_EMPLOYEE_PATTERN } from './analyze.constants';
import type { AnalyzeResult } from './analyze.types';

export const analyzeEmployee = async (
    employeeId: string,
    { from, to }: { from: Date; to: Date },
): Promise<AnalyzeResult> => {
    const cacheKey = ANALYZE_KEY(
        employeeId,
        toZonedDateKey(from, PERFORMANCE_TIME_ZONE),
        toZonedDateKey(to, PERFORMANCE_TIME_ZONE),
    );

    const cached = await redisRecord.get(cacheKey);
    if (cached) {
        const result = JSON.parse(cached) as Partial<AnalyzeResult>;
        if (result.grade && result.range && result.devices && result.received && result.delegated)
            return result as AnalyzeResult;
    }

    return singleFlight(cacheKey, async () => {
        const result = await score(employeeId, from, to);
        await redisRecord.set(cacheKey, result, jitter(REDIS_TTL));
        return result;
    });
};

export const invalidateAnalyze = async (employeeId: string): Promise<void> => {
    await Promise.all([dropByPattern(ANALYZE_EMPLOYEE_PATTERN(employeeId)), invalidateDisputes(employeeId)]);
};
