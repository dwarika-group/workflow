import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import {
    reportChainlistTasksWhere,
    reportChecklistTasksWhere,
    reportDelegatedChecklistTasksWhere,
} from 'modules/performance/performance.model';

const TASK_RANGE_SELECT = { id: true, planned_at: true, completed_at: true };

export type ChecklistRangeRow = Prisma.ChecklistTaskGetPayload<{
    select: typeof TASK_RANGE_SELECT;
}>;
export type ChainlistRangeRow = Prisma.ChainlistRowTaskGetPayload<{
    select: typeof TASK_RANGE_SELECT;
}>;

export const findEmployeeBasic = (employeeId: string) =>
    prisma.employee.findUnique({
        where: { id: employeeId },
        select: { start_time: true, working_hours: true, break_duration: true },
    });

export const findTasksInRange = (employeeId: string, start: Date, end: Date): Promise<ChecklistRangeRow[]> =>
    prisma.checklistTask.findMany({
        where: reportChecklistTasksWhere(employeeId, start, end),
        select: TASK_RANGE_SELECT,
    });

export const findDelegatedTasksInRange = (employeeId: string, start: Date, end: Date): Promise<ChecklistRangeRow[]> =>
    prisma.checklistTask.findMany({
        where: reportDelegatedChecklistTasksWhere(employeeId, start, end),
        select: TASK_RANGE_SELECT,
    });

export const findChainlistRowTasksInRange = async (
    employeeId: string,
    start: Date,
    end: Date,
): Promise<ChainlistRangeRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: await reportChainlistTasksWhere(employeeId, start, end),
        select: TASK_RANGE_SELECT,
    });

export const sumDiscreditPoints = async (employeeId: string): Promise<number> => {
    const { _sum } = await prisma.performanceDiscredit.aggregate({
        where: { employee_id: employeeId },
        _sum: { points: true },
    });
    return _sum.points ?? 0;
};
