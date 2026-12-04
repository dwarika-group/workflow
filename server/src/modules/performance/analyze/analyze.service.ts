import { redisRecord } from 'config/redisRecord.config';
import { jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { summarizeAttendance } from 'modules/attendance/records/records.service';
import { toZonedUTCDay, toZonedUTCDayEnd } from 'util/timezone.util';
import { invalidateDisputes } from 'modules/performance/disputes/disputes.service';
import { isChainlistTaskLate, isChecklistTaskLate } from 'modules/performance/performance.model';
import { scorePerformance } from '../performance.scoring';
import { REDIS_TTL, ANALYZE_KEY, ANALYZE_EMPLOYEE_PATTERN } from './analyze.constants';
import type { AnalyzeResult } from './analyze.types';
import {
    findChainlistRowTasksInRange,
    findDelegatedTasksInRange,
    findEmployeeBasic,
    findTasksInRange,
    sumDiscreditPoints,
} from './analyze.model';
import type { ChainlistRangeRow, ChecklistRangeRow } from './analyze.model';

function countCheckpoints(checklists: ChecklistRangeRow[], chainlists: ChainlistRangeRow[] = []) {
    const total = checklists.length + chainlists.length;
    const pending =
        checklists.filter((task) => !task.completed_at).length + chainlists.filter((task) => !task.completed_at).length;
    const delayed = checklists.filter(isChecklistTaskLate).length + chainlists.filter(isChainlistTaskLate).length;
    return { completed: total - pending - delayed, delayed, pending };
}

export const buildAnalysis = async (
    employeeId: string,
    { from, to }: { from: Date; to: Date },
    cacheAttendance = true,
): Promise<AnalyzeResult> => {
    const start = toZonedUTCDay(from);
    const endOfDay = toZonedUTCDayEnd(to);
    const employee = await findEmployeeBasic(employeeId);
    if (!employee) throw err('Employee could not be found.', 404);

    const [receivedChecklists, receivedChainlists, delegatedChecklists, { devices: attendance }, discreditPoints] =
        await Promise.all([
            findTasksInRange(employeeId, start, endOfDay),
            findChainlistRowTasksInRange(employeeId, start, endOfDay),
            findDelegatedTasksInRange(employeeId, start, endOfDay),
            summarizeAttendance(employeeId, { from, to }, cacheAttendance),
            sumDiscreditPoints(employeeId),
        ]);

    return {
        employee_id: employeeId,
        ...scorePerformance(
            {
                received: receivedChecklists.length + receivedChainlists.length,
                ...countCheckpoints(receivedChecklists, receivedChainlists),
            },
            { delegated: delegatedChecklists.length, ...countCheckpoints(delegatedChecklists) },
            attendance.map(({ summary }) => summary),
            employee,
            discreditPoints,
        ),
        attendance,
    };
};

export const analyzeEmployee = async (
    employeeId: string,
    { from, to }: { from: Date; to: Date },
): Promise<AnalyzeResult> => {
    const start = toZonedUTCDay(from);
    const endOfDay = toZonedUTCDayEnd(to);
    const cacheKey = ANALYZE_KEY(employeeId, start.toISOString(), endOfDay.toISOString());

    const cached = await redisRecord.get(cacheKey);
    if (cached) {
        const result = JSON.parse(cached) as Partial<AnalyzeResult>;
        if (result.grade && result.received && result.delegated) return result as AnalyzeResult;
    }

    return singleFlight(cacheKey, async () => {
        const result = await buildAnalysis(employeeId, { from, to });
        await redisRecord.set(cacheKey, result, jitter(REDIS_TTL));
        return result;
    });
};

export const invalidateAnalyze = async (employeeId: string): Promise<void> => {
    await Promise.all([dropByPattern(ANALYZE_EMPLOYEE_PATTERN(employeeId)), invalidateDisputes(employeeId)]);
};
