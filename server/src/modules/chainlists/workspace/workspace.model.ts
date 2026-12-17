import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { WORKSPACE_TASK_SELECT } from './workspace.constants';
import {
    actionableStepTaskWhere,
    pendingStepTaskWhere,
    projectDoerListWhere,
} from 'modules/chainlists/chainlists.model';
import { STEP_SETTING_TYPE, stepFlagIs } from 'util/settings.util';

export type WorkspaceTaskRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof WORKSPACE_TASK_SELECT }>;

export const findWorkspaceTasksForEmployee = async (
    employeeId: string,
    includeCompleted: boolean,
): Promise<WorkspaceTaskRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: await (includeCompleted ? actionableStepTaskWhere : pendingStepTaskWhere)(employeeId),
        select: WORKSPACE_TASK_SELECT,
    });

export const findWorkspaceTasksByIds = (ids: string[]): Promise<WorkspaceTaskRow[]> =>
    prisma.chainlistRowTask.findMany({
        where: { id: { in: ids } },
        select: WORKSPACE_TASK_SELECT,
    });

export const findChooseDoerCandidates = async (
    employeeId: string,
    extraWhere: Prisma.ChainlistRowTaskWhereInput = {},
): Promise<{ id: string; row_id: string; planned_at: Date | null; step: { id: string; position: number } }[]> =>
    prisma.chainlistRowTask.findMany({
        where: {
            completed_at: null,
            cancelled_at: null,
            step: stepFlagIs(STEP_SETTING_TYPE.CHOOSE_DOER, true),
            project: await projectDoerListWhere(employeeId),
            ...extraWhere,
        },
        select: { id: true, row_id: true, planned_at: true, step: { select: { id: true, position: true } } },
    });
