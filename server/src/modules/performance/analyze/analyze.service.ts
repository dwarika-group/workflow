import { redisRecord } from 'config/redisRecord.config';
import { REMINDER_TASKS_REVISION } from 'modules/checklists/reminder.constants';
import { redis, jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { summarizeAttendance } from 'modules/attendance/records/records.service';
import { toZonedUTCDay, toZonedUTCDayEnd } from 'util/timezone.util';
import { invalidateDetails } from 'modules/performance/details/details.service';
import { isChainlistTaskLate, isChecklistTaskLate } from 'modules/performance/performance.model';
import { REDIS_TTL, ANALYZE_KEY, ANALYZE_EMPLOYEE_PATTERN } from './analyze.constants';
import type { AnalyzeResult } from './analyze.types';
import {
    findChainlistRowTasksInRange,
    findDelegatedTasksInRange,
    findEmployeeBasic,
    findTasksInRange,
} from './analyze.model';
import type { ChainlistRangeRow, ChecklistRangeRow } from './analyze.model';

function countCheckpoints(checklists: ChecklistRangeRow[], chainlists: ChainlistRangeRow[] = []) {
    const total = checklists.length + chainlists.length;
    const pending =
        checklists.filter((task) => !task.completed_at).length + chainlists.filter((task) => !task.completed_at).length;
    const delayed = checklists.filter(isChecklistTaskLate).length + chainlists.filter(isChainlistTaskLate).length;
    return { completed: total - pending - delayed, delayed, pending };
}

const buildAnalysis = async (
    employeeId: string,
    start: Date,
    endOfDay: Date,
    from: Date,
    to: Date,
): Promise<AnalyzeResult> => {
    const employee = await findEmployeeBasic(employeeId);
    if (!employee) throw err('Employee could not be found.', 404);

    const [receivedChecklists, receivedChainlists, delegatedChecklists, { devices: attendance }] = await Promise.all([
        findTasksInRange(employeeId, start, endOfDay),
        findChainlistRowTasksInRange(employeeId, start, endOfDay),
        findDelegatedTasksInRange(employeeId, start, endOfDay),
        summarizeAttendance(employeeId, { from, to }),
    ]);

    return {
        employee_id: employeeId,
        received: {
            received: receivedChecklists.length + receivedChainlists.length,
            ...countCheckpoints(receivedChecklists, receivedChainlists),
        },
        delegated: {
            delegated: delegatedChecklists.length,
            ...countCheckpoints(delegatedChecklists),
        },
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
        if (result.received && result.delegated) return result as AnalyzeResult;
    }

    return singleFlight(cacheKey, async () => {
        const result = await buildAnalysis(employeeId, start, endOfDay, from, to);
        await redisRecord.set(cacheKey, result, jitter(REDIS_TTL));
        return result;
    });
};

export const invalidateAnalyze = async (employeeId: string): Promise<void> => {
    await Promise.all([
        dropByPattern(ANALYZE_EMPLOYEE_PATTERN(employeeId)),
        invalidateDetails(employeeId),
        redis.del(REMINDER_TASKS_REVISION(employeeId)),
    ]);
};
