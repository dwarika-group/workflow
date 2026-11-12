import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { pendingStepTaskWhere } from 'modules/chainlists/chainlists.model';
import { pendingChecklistTaskWhere } from 'modules/checklists/checklists.model';
import { CHECKLIST_TASK_SELECT, CHAINLIST_TASK_SELECT } from './details.constants';

export type ChecklistDetailRow = Prisma.ChecklistTaskGetPayload<{ select: typeof CHECKLIST_TASK_SELECT }>;
export type ChainlistDetailRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof CHAINLIST_TASK_SELECT }>;

export interface PlannedRange {
    start: Date;
    end: Date;
}

export interface PendingTasks {
    checklistTasks: ChecklistDetailRow[];
    chainlistTasks: ChainlistDetailRow[];
}

const plannedWithin = (range?: PlannedRange) => (range ? { planned_at: { gte: range.start, lte: range.end } } : {});

export const findEmployeeBasic = (employeeId: string) =>
    prisma.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, deleted_at: true },
    });

export const findPendingChecklistTasks = (employeeId: string, range?: PlannedRange): Promise<ChecklistDetailRow[]> =>
    prisma.checklistTask.findMany({
        where: { ...pendingChecklistTaskWhere(employeeId), ...plannedWithin(range) },
        select: CHECKLIST_TASK_SELECT,
    });

export const findPendingChainlistTasks = async (
    employeeId: string,
    range?: PlannedRange,
): Promise<ChainlistDetailRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: { ...(await pendingStepTaskWhere(employeeId)), ...plannedWithin(range) },
        select: CHAINLIST_TASK_SELECT,
    });

export const findPendingTasks = async (employeeId: string, range?: PlannedRange): Promise<PendingTasks> => {
    const [checklistTasks, chainlistTasks] = await Promise.all([
        findPendingChecklistTasks(employeeId, range),
        findPendingChainlistTasks(employeeId, range),
    ]);
    return { checklistTasks, chainlistTasks };
};
