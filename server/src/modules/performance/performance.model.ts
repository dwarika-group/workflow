import { PERFORMANCE_TIME_ZONE } from './performance.constants';
import type { Prisma } from '@prisma/client';
import { actionableStepTaskWhere } from 'modules/chainlists/chainlists.model';
import { fromZonedWallClock, toUTCDateOnly } from 'util/timezone.util';

export const reportChecklistTasksWhere = (
    employeeId: string,
    start: Date,
    end: Date,
): Prisma.ChecklistTaskWhereInput => ({
    doer_id: employeeId,
    planned_at: { gte: start, lte: end },
});

export const reportDelegatedChecklistTasksWhere = (
    employeeId: string,
    start: Date,
    end: Date,
): Prisma.ChecklistTaskWhereInput => ({
    assigner_id: employeeId,
    doer_id: { not: employeeId },
    planned_at: { gte: start, lte: end },
});

export const reportChainlistTasksWhere = async (
    employeeId: string,
    start: Date,
    end: Date,
): Promise<Prisma.ChainlistRowTaskWhereInput> => ({
    ...(await actionableStepTaskWhere(employeeId)),
    planned_at: { gte: start, lte: end },
});

export const isChecklistTaskLate = (task: { planned_at: Date; completed_at: Date | null }): boolean => {
    const nextDay = toUTCDateOnly(task.planned_at);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    return task.completed_at !== null && task.completed_at >= fromZonedWallClock(nextDay, PERFORMANCE_TIME_ZONE);
};

export const isChainlistTaskLate = (task: { planned_at: Date | null; completed_at: Date | null }): boolean =>
    task.completed_at !== null && task.planned_at !== null && task.completed_at > task.planned_at;
