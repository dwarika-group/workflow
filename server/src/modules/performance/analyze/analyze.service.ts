import { PERFORMANCE_TIME_ZONE } from '../performance.constants';
import { dropCachedPattern, readCached } from 'util/cacheBuild.util';
import { toZonedDateKey } from 'util/timezone.util';
import { invalidateDisputes } from 'modules/performance/disputes/disputes.service';
import { score } from '../performance.service';
import { ANALYZE_EMPLOYEE_PATTERN, ANALYZE_ITEM_KEY } from './analyze.constants';
import type { AnalyzeResult } from './analyze.types';

export const analyzeEmployee = (employeeId: string, { from, to }: { from: Date; to: Date }): Promise<AnalyzeResult> =>
    readCached(
        ANALYZE_ITEM_KEY(
            employeeId,
            toZonedDateKey(from, PERFORMANCE_TIME_ZONE),
            toZonedDateKey(to, PERFORMANCE_TIME_ZONE),
        ),
        () => score(employeeId, from, to),
    );

export const invalidateAnalyze = async (employeeId: string): Promise<void> => {
    await dropCachedPattern(ANALYZE_EMPLOYEE_PATTERN(employeeId));
    await invalidateDisputes(employeeId);
};
