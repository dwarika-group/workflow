import { redis, jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { summarizeAttendance } from 'modules/attendance/records/records.service';
import { toZonedUTCDay, toZonedUTCDayEnd } from 'util/timezone.util';
import { invalidateDetails } from 'modules/performance/details/details.service';
import { REDIS_TTL, ANALYZE_KEY, ANALYZE_EMPLOYEE_PATTERN } from './analyze.constants';
import type { AnalyzeResult } from './analyze.types';
import { findChainlistRowTasksInRange, findEmployeeBasic, findTasksInRange } from './analyze.model';

const buildAnalysis = async (
    employeeId: string,
    start: Date,
    endOfDay: Date,
    from: Date,
    to: Date,
): Promise<AnalyzeResult> => {
    const employee = await findEmployeeBasic(employeeId);
    if (!employee) throw err('Employee could not be found.', 404);

    const [checklistTasks, chainlistRowTasks, { devices: attendance }] = await Promise.all([
        findTasksInRange(employeeId, start, endOfDay),
        findChainlistRowTasksInRange(employeeId, start, endOfDay),
        summarizeAttendance(employeeId, { from, to }),
    ]);

    const tasks = [...checklistTasks, ...chainlistRowTasks];

    const total = tasks.length;
    const completedTasks = tasks.filter((t) => t.completed_at);
    const completed = completedTasks.length;
    const incomplete = total - completed;

    const completedChecklist = checklistTasks.filter((t) => t.completed_at);
    const completedChainlist = chainlistRowTasks.filter((t) => t.completed_at);
    const delayed =
        completedChecklist.filter((t) => t.completed_at! > toZonedUTCDayEnd(t.planned_at)).length +
        completedChainlist.filter((t) => t.completed_at! > t.planned_at!).length;
    const ontime = completed - delayed;

    return {
        employee_id: employeeId,
        assignments: { assigned: total, completed, incomplete },
        deadlines: {
            assigned: completed,
            completed: ontime,
            incomplete: delayed,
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

    const cached = await redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as AnalyzeResult;

    return singleFlight(cacheKey, async () => {
        const result = await buildAnalysis(employeeId, start, endOfDay, from, to);
        await redis.set(cacheKey, JSON.stringify(result), 'EX', jitter(REDIS_TTL));
        return result;
    });
};

export const invalidateAnalyze = async (employeeId: string): Promise<void> => {
    await Promise.all([dropByPattern(ANALYZE_EMPLOYEE_PATTERN(employeeId)), invalidateDetails(employeeId)]);
};
