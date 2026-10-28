import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { WORKSPACE_TASK_SELECT } from './workspace.constants';
import { projectDoerListWhere } from 'modules/chainlists/chainlists.model';
import { STEP_SETTING_TYPE, stepFlagIs } from 'util/settings.util';

export type WorkspaceTaskRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof WORKSPACE_TASK_SELECT }>;

export const findPendingTasksForBlueprints = async (
    blueprintIds: string[],
    employeeId: string,
    extraWhere: Prisma.ChainlistRowTaskWhereInput = {},
    order: string = 'NEWEST',
): Promise<WorkspaceTaskRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: {
            blueprint_id: { in: blueprintIds },
            step: { type: { not: 'LINK' }, ...stepFlagIs(STEP_SETTING_TYPE.UTILITY_MODE, false) },
            planned_at: { not: null },
            completed_at: null,
            cancelled_at: null,
            OR: [{ doer_id: employeeId }, { doer_id: null, step: { doers: { some: { doer_id: employeeId } } } }],
            project: await projectDoerListWhere(employeeId),
            ...extraWhere,
        },
        select: WORKSPACE_TASK_SELECT,
        orderBy: { planned_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findWorkspaceTasksByIds = (ids: string[]): Promise<WorkspaceTaskRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: { id: { in: ids } },
        select: WORKSPACE_TASK_SELECT,
    });

export const findChosenDoerIds = (ids: string[]): Promise<{ id: string; doer_id: string | null }[]> =>
    prisma.chainlistRowTask.findMany({
        where: { id: { in: ids } },
        select: { id: true, doer_id: true },
    });

export const findChooseDoerCandidates = async (
    blueprintIds: string[],
    employeeId: string,
): Promise<{ id: string; row_id: string; step: { id: string; position: number } }[]> =>
    prisma.chainlistRowTask.findMany({
        where: {
            blueprint_id: { in: blueprintIds },
            planned_at: null,
            completed_at: null,
            cancelled_at: null,
            step: stepFlagIs(STEP_SETTING_TYPE.CHOOSE_DOER, true),
            project: await projectDoerListWhere(employeeId),
        },
        select: { id: true, row_id: true, step: { select: { id: true, position: true } } },
    });
