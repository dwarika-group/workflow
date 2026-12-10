import { PERFORMANCE_TIME_ZONE } from './performance.constants';
import { findAttendanceSummaryRows } from 'modules/attendance/records/records.model';
import { groupAttendanceDays, summarizeAttendanceDays } from 'modules/attendance/records/records.service';
import {
    findChainlistRowTasksInRange,
    findDelegatedTasksInRange,
    findEmployeeBasic,
    findTasksInRange,
} from 'modules/performance/analyze/analyze.model';
import type { ChainlistRangeRow, ChecklistRangeRow } from 'modules/performance/analyze/analyze.model';
import { fromZonedWallClock, toZonedUTCDay } from 'util/timezone.util';
import { err } from 'util/errors.util';
import { isChainlistTaskLate, isChecklistTaskLate } from './performance.model';
import { deviceScore, gradeForComponents, taskScore } from './performance.scoring';

const DAY_MS = 24 * 60 * 60 * 1000;

function countCheckpoints(checklists: ChecklistRangeRow[], chainlists: ChainlistRangeRow[] = []) {
    const total = checklists.length + chainlists.length;
    const pending =
        checklists.filter((task) => !task.completed_at).length + chainlists.filter((task) => !task.completed_at).length;
    const delayed = checklists.filter(isChecklistTaskLate).length + chainlists.filter(isChainlistTaskLate).length;
    const counts = { total, completed: total - pending - delayed, delayed, pending };
    return { ...counts, score: taskScore(counts) };
}

export const score = async (employeeId: string, fromDate: Date, toDate: Date) => {
    const firstDay = toZonedUTCDay(fromDate, PERFORMANCE_TIME_ZONE);
    const lastDay = toZonedUTCDay(toDate, PERFORMANCE_TIME_ZONE);
    const days = (lastDay.getTime() - firstDay.getTime()) / DAY_MS + 1;
    if (days < 1) throw err('The end date must be on or after the start date.', 422);

    const start = fromZonedWallClock(firstDay, PERFORMANCE_TIME_ZONE);
    const end = new Date(fromZonedWallClock(new Date(lastDay.getTime() + DAY_MS), PERFORMANCE_TIME_ZONE).getTime() - 1);
    const [employee, receivedChecklists, receivedChainlists, delegatedChecklists, attendance] = await Promise.all([
        findEmployeeBasic(employeeId),
        findTasksInRange(employeeId, firstDay, lastDay),
        findChainlistRowTasksInRange(employeeId, start, end),
        findDelegatedTasksInRange(employeeId, firstDay, lastDay),
        findAttendanceSummaryRows(employeeId, start, end),
    ]);
    if (!employee) throw err('Employee could not be found.', 404);

    const received = countCheckpoints(receivedChecklists, receivedChainlists);
    const delegated = countCheckpoints(delegatedChecklists);
    const devices = groupAttendanceDays(attendance, PERFORMANCE_TIME_ZONE).map(({ name, days: deviceDays }) => {
        const display = summarizeAttendanceDays(deviceDays);
        return {
            name,
            avgIn: display.avg_check_in_time,
            avgOut: display.avg_check_out_time,
            avgWorkingHours: display.avg_work_duration === null ? null : display.avg_work_duration / 60,
            avgBreakHours: display.avg_break_duration === null ? null : display.avg_break_duration / 60,
            score: deviceScore(deviceDays, days, employee),
        };
    });

    return {
        employeeId,
        range: { from: firstDay.toISOString().slice(0, 10), to: lastDay.toISOString().slice(0, 10), days },
        received,
        delegated,
        devices,
        grade: gradeForComponents(
            received.score,
            delegated.score,
            devices.map(({ score: value }) => value),
        ),
    };
};
