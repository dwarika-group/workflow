import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { projectDoerAuthorizedWhere } from 'modules/chainlists/chainlists.model';
import { STEP_SETTING_TYPE, stepFlagIs } from 'util/settings.util';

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
        select: { id: true, deleted_at: true },
    });

export const findTasksInRange = (employeeId: string, start: Date, end: Date): Promise<ChecklistRangeRow[]> =>
    prisma.checklistTask.findMany({
        where: {
            doer_id: employeeId,
            planned_at: { gte: start, lte: end },
        },
        select: TASK_RANGE_SELECT,
    });

export const findChainlistRowTasksInRange = (
    employeeId: string,
    start: Date,
    end: Date,
): Promise<ChainlistRangeRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: {
            OR: [
                { doer_id: employeeId },
                {
                    doer_id: null,
                    step: { doers: { some: { doer_id: employeeId } } },
                },
            ],
            step: stepFlagIs(STEP_SETTING_TYPE.UTILITY_MODE, false),
            planned_at: { gte: start, lte: end },
            cancelled_at: null,
            project: projectDoerAuthorizedWhere(employeeId),
        },
        select: TASK_RANGE_SELECT,
    });
