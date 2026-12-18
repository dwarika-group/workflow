import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { pendingStepTaskWhere } from 'modules/chainlists/chainlists.model';
import { pendingChecklistTaskWhere } from 'modules/checklists/checklists.model';
import {
    reportChainlistTasksWhere,
    reportChecklistTasksWhere,
    reportDelegatedChecklistTasksWhere,
} from 'modules/performance/performance.model';
import {
    CHECKLIST_TASK_SELECT,
    CHAINLIST_TASK_SELECT,
    CHECKLIST_REPORT_TASK_SELECT,
    CHAINLIST_REPORT_TASK_SELECT,
} from './disputes.constants';

export type ChecklistDisputeRow = Prisma.ChecklistTaskGetPayload<{ select: typeof CHECKLIST_TASK_SELECT }>;
export type ChainlistDisputeRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof CHAINLIST_TASK_SELECT }>;
export type ChecklistReportRow = Prisma.ChecklistTaskGetPayload<{ select: typeof CHECKLIST_REPORT_TASK_SELECT }>;
export type ChainlistReportRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof CHAINLIST_REPORT_TASK_SELECT }>;

export interface PlannedRange {
    start: Date;
    end: Date;
}

export interface PendingTasks {
    checklistTasks: ChecklistDisputeRow[];
    chainlistTasks: ChainlistDisputeRow[];
}

export interface ReportTasks {
    checklistTasks: ChecklistReportRow[];
    chainlistTasks: ChainlistReportRow[];
}

const plannedWithin = (range?: PlannedRange) => (range ? { planned_at: { gte: range.start, lte: range.end } } : {});

export const findEmployeeBasic = (employeeId: string) =>
    prisma.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, deleted_at: true },
    });

export const findPendingChecklistTasks = (employeeId: string, range?: PlannedRange): Promise<ChecklistDisputeRow[]> =>
    prisma.checklistTask.findMany({
        where: { ...pendingChecklistTaskWhere(employeeId), ...plannedWithin(range) },
        select: CHECKLIST_TASK_SELECT,
    });

export const findPendingChainlistTasks = async (
    employeeId: string,
    range?: PlannedRange,
): Promise<ChainlistDisputeRow[]> =>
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

export const findReportTasksByIds = async (ids: string[]): Promise<ReportTasks> => {
    const [checklistTasks, chainlistTasks] = await Promise.all([
        prisma.checklistTask.findMany({ where: { id: { in: ids } }, select: CHECKLIST_REPORT_TASK_SELECT }),
        prisma.chainlistRowTask.findMany({ where: { id: { in: ids } }, select: CHAINLIST_REPORT_TASK_SELECT }),
    ]);
    return { checklistTasks, chainlistTasks };
};

export const findReportTasks = async (
    employeeId: string,
    range: PlannedRange,
    chainlistRange = range,
): Promise<ReportTasks> => {
    const [checklistTasks, chainlistTasks] = await Promise.all([
        prisma.checklistTask.findMany({
            where: {
                OR: [
                    reportChecklistTasksWhere(employeeId, range.start, range.end),
                    reportDelegatedChecklistTasksWhere(employeeId, range.start, range.end),
                ],
            },
            select: CHECKLIST_REPORT_TASK_SELECT,
        }),
        prisma.chainlistRowTask.findMany({
            where: await reportChainlistTasksWhere(employeeId, chainlistRange.start, chainlistRange.end),
            select: CHAINLIST_REPORT_TASK_SELECT,
        }),
    ]);
    return { checklistTasks, chainlistTasks };
};
