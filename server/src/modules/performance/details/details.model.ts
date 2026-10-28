import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { projectDoerAuthorizedWhere } from 'modules/chainlists/chainlists.model';
import { STEP_SETTING_TYPE, stepFlagIs } from 'util/settings.util';
import { CHECKLIST_TASK_SELECT, CHAINLIST_TASK_SELECT } from './details.constants';

export type ChecklistDetailRow = Prisma.ChecklistTaskGetPayload<{ select: typeof CHECKLIST_TASK_SELECT }>;
export type ChainlistDetailRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof CHAINLIST_TASK_SELECT }>;

export const findEmployeeBasic = (employeeId: string) =>
    prisma.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, deleted_at: true },
    });

export const findPendingChecklistTasks = (employeeId: string, start: Date, end: Date): Promise<ChecklistDetailRow[]> =>
    prisma.checklistTask.findMany({
        where: {
            doer_id: employeeId,
            completed_at: null,
            planned_at: { gte: start, lte: end },
        },
        select: CHECKLIST_TASK_SELECT,
    });

export const findPendingChainlistTasks = (employeeId: string, start: Date, end: Date): Promise<ChainlistDetailRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: {
            OR: [{ doer_id: employeeId }, { doer_id: null, step: { doers: { some: { doer_id: employeeId } } } }],
            step: stepFlagIs(STEP_SETTING_TYPE.UTILITY_MODE, false),
            completed_at: null,
            cancelled_at: null,
            planned_at: { gte: start, lte: end },
            project: projectDoerAuthorizedWhere(employeeId),
        },
        select: CHAINLIST_TASK_SELECT,
    });
