import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { WORKSPACE_TASK_SELECT } from './workspace.constants';
import { pendingStepTaskWhere, projectDoerListWhere } from 'modules/chainlists/chainlists.model';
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
            ...(await pendingStepTaskWhere(employeeId)),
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

const SEARCH_DOER_SELECT = { id: true, name: true, designation: true, deleted_at: true };

export const findWorkspaceSearchDoers = async (taskIds: string[]) => {
    const rows = await prisma.chainlistRowTask.findMany({
        where: { id: { in: taskIds } },
        select: {
            id: true,
            doer: { select: SEARCH_DOER_SELECT },
            step: { select: { doers: { select: { doer: { select: SEARCH_DOER_SELECT } } } } },
            project: { select: { doer_mode: true, doer_list: { select: { doer_id: true } } } },
        },
    });

    return new Map(
        rows.map(({ id, doer, step, project }) => {
            const listedDoers = new Set(project.doer_list.map(({ doer_id }) => doer_id));
            const assignees = doer ? [doer] : step.doers.map((assignment) => assignment.doer);
            const terms = assignees
                .filter(({ id: doerId, deleted_at }) => {
                    if (deleted_at) return false;
                    if (project.doer_mode === 'WHITELIST') return listedDoers.has(doerId);
                    if (project.doer_mode === 'BLACKLIST') return !listedDoers.has(doerId);
                    return true;
                })
                .flatMap(({ name, designation }) => [name, designation]);
            return [id, terms];
        }),
    );
};

export const findChooseDoerCandidates = async (
    blueprintIds: string[],
    employeeId: string,
    extraWhere: Prisma.ChainlistRowTaskWhereInput = {},
): Promise<{ id: string; row_id: string; planned_at: Date | null; step: { id: string; position: number } }[]> =>
    prisma.chainlistRowTask.findMany({
        where: {
            blueprint_id: { in: blueprintIds },
            completed_at: null,
            cancelled_at: null,
            step: stepFlagIs(STEP_SETTING_TYPE.CHOOSE_DOER, true),
            project: await projectDoerListWhere(employeeId),
            ...extraWhere,
        },
        select: { id: true, row_id: true, planned_at: true, step: { select: { id: true, position: true } } },
    });
