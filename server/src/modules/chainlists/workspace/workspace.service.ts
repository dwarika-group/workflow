import { getCacheRevision } from 'config/cache.config';
import type { Prisma } from '@prisma/client';
import { buildYearWhere, getDateTokens, matchesSearch, searchKeywords } from 'util/search.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { emitToAll } from 'core/emitter';
import logger from 'util/logger.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    WORKSPACE_LIST_IDS_KEY,
    WORKSPACE_SEARCH_IDS_KEY,
    WORKSPACE_DOER_SEARCH_REVISION_KEY,
} from './workspace.constants';
import { WORKSPACE_TASK_KEY } from 'modules/chainlists/timeline/timeline.constants';
import { err } from 'util/errors.util';
import { isResolutionBlocked } from 'util/fileUpload.util';
import { readStepSettings } from 'util/settings.util';
import type { WorkspaceTaskRow } from './workspace.model';
import type { WorkspaceTasksResult } from './workspace.types';
import {
    findChooseDoerCandidates,
    findPendingTasksForBlueprints,
    findWorkspaceTasksByIds,
    findWorkspaceSearchDoers,
} from './workspace.model';
import { findVisibleRootBlueprintIds } from 'modules/chainlists/chainlists.model';
import {
    findLinkEdges,
    findPreviousStepState,
    findLastExecutedStepState,
    findEmployeeStepDoerSet,
} from 'modules/chainlists/timeline/timeline.model';
import { wasPreviousStepContinued } from 'modules/chainlists/timeline/timeline.service';
import { buildLinkGraph, findReachableIds } from 'modules/chainlists/timeline/timeline.reachability';
import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';
import { shapeWorkspaceTask } from './workspace.view';

const requireBlueprintDoer = async (blueprintId: string, employeeId: string): Promise<void> => {
    const visibleRootIds = await findVisibleRootBlueprintIds(employeeId);
    if (!visibleRootIds.includes(blueprintId)) throw err('Not assigned to blueprint.', 403);
};

const resolveDescendantBlueprintIds = async (rootBlueprintId: string): Promise<string[]> => {
    const edges = await findLinkEdges();
    return findReachableIds(buildLinkGraph(edges), rootBlueprintId);
};

const findChooseDoerTaskIds = async (
    blueprintIds: string[],
    employeeId: string,
    extraWhere?: Prisma.ChainlistRowTaskWhereInput,
): Promise<string[]> => {
    const candidates = await findChooseDoerCandidates(blueprintIds, employeeId, extraWhere);
    if (candidates.length === 0) return [];

    const previousStates = await Promise.all(
        candidates.map((c) => findPreviousStepState(c.row_id, c.step.id, c.step.position)),
    );
    const continued = candidates
        .map((c, i) => ({ candidate: c, previous: previousStates[i] }))
        .filter(
            (
                entry,
            ): entry is {
                candidate: (typeof candidates)[number];
                previous: NonNullable<(typeof previousStates)[number]>;
            } =>
                !!entry.previous &&
                (entry.candidate.planned_at !== null ||
                    wasPreviousStepContinued(entry.previous, entry.candidate.step.id)),
        );

    const lastExecutedStates = await Promise.all(
        continued.map((entry) => findLastExecutedStepState(entry.candidate.row_id, entry.candidate.step.position)),
    );
    const deciders = continued.map((entry, i) => lastExecutedStates[i] ?? entry.previous);
    const doerStepIds = await findEmployeeStepDoerSet(
        deciders.filter((decider) => !decider.doer_id).map((decider) => decider.step_id),
        employeeId,
    );
    return continued
        .filter((_, i) => {
            const decider = deciders[i]!;
            return decider.doer_id ? decider.doer_id === employeeId : doerStepIds.has(decider.step_id);
        })
        .map((entry) => entry.candidate.id);
};

const formatDurationTerm = (minutes: number): string => {
    if (minutes % 1440 === 0 && minutes / 1440 <= 30) {
        const days = minutes / 1440;
        return `${days} day${days === 1 ? '' : 's'}`;
    }
    if (minutes % 60 === 0 && minutes / 60 <= 23) {
        const hours = minutes / 60;
        return `${hours} hour${hours === 1 ? '' : 's'}`;
    }
    return `${minutes} minute${minutes === 1 ? '' : 's'}`;
};

const matchesWorkspaceTerm = (t: WorkspaceTaskRow, term: readonly string[], doers?: string[]): boolean => {
    const hasAttachments = ((t.attachments as TaskAttachment[] | null) ?? []).length > 0;
    const { setting_file_upload } = readStepSettings(t.step.settings);
    const availableResolutions = [
        ...(isResolutionBlocked(setting_file_upload, 'COMPLETED', hasAttachments) ? [] : ['Yes']),
        ...(isResolutionBlocked(setting_file_upload, 'CANCELLED', hasAttachments) ? [] : ['No']),
    ];
    return matchesSearch(
        term,
        t.row.serial_number,
        ...((t.row.form_data ?? []) as { data: string | string[] }[]).map((field) => field?.data),
        t.planned_at ? getDateTokens(t.planned_at) : [],
        formatDurationTerm(t.step.duration),
        availableResolutions,
        t.step.name,
        t.project.name,
        t.blueprint.name,
        doers,
    );
};

const findPendingWorkspaceRows = async (
    blueprintId: string,
    employeeId: string,
    order: string,
    year: number | null,
) => {
    const blueprintIds = await resolveDescendantBlueprintIds(blueprintId);
    const plannedYear = buildYearWhere(year, 'planned_at');
    const [rows, chooseDoerIds] = await Promise.all([
        findPendingTasksForBlueprints(blueprintIds, employeeId, plannedYear, order),
        findChooseDoerTaskIds(blueprintIds, employeeId, year ? { OR: [{ planned_at: null }, plannedYear] } : undefined),
    ]);
    const present = new Set(rows.map(({ id }) => id));
    const missingIds = chooseDoerIds.filter((id) => !present.has(id));
    const choiceRows = missingIds.length ? await findWorkspaceTasksByIds(missingIds) : [];
    const direction = order === 'OLDEST' ? 1 : -1;
    return [...rows, ...choiceRows].sort((a, b) => {
        if ((a.planned_at === null) !== (b.planned_at === null)) return a.planned_at === null ? -1 : 1;
        return (
            direction * ((a.planned_at?.getTime() ?? 0) - (b.planned_at?.getTime() ?? 0)) || a.id.localeCompare(b.id)
        );
    });
};

const includeChoiceAccess = async (items: ReturnType<typeof shapeWorkspaceTask>[], employeeId: string) => {
    const choices = items.filter((task) => task.setting_choose_doer);
    if (!choices.length) return items;
    const allowed = new Set(
        await findChooseDoerTaskIds([...new Set(choices.map((task) => task.blueprint_id))], employeeId, {
            id: { in: choices.map((task) => task.id) },
        }),
    );
    return items.map((task) => (allowed.has(task.id) ? { ...task, can_choose_doer: true } : task));
};

export const fetchWorkspaceTasks = async (
    blueprintId: string,
    employeeId: string,
    page: number = 1,
    order: string = 'NEWEST',
    year: number | null = null,
): Promise<WorkspaceTasksResult> => {
    await requireBlueprintDoer(blueprintId, employeeId);

    const { items, pagination } = await cacheAsideList({
        idsKey: WORKSPACE_LIST_IDS_KEY(blueprintId, employeeId, order, year),
        itemKey: WORKSPACE_TASK_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const allRows = await findPendingWorkspaceRows(blueprintId, employeeId, order, year);
            return { ids: allRows.map((r) => r.id), rows: allRows };
        },
        fetchMissing: findWorkspaceTasksByIds,
        shape: shapeWorkspaceTask,
    });

    return { tasks: await includeChoiceAccess(items, employeeId), pagination };
};

export const queryWorkspaceTasks = async (
    blueprintId: string,
    q: string,
    employeeId: string,
    page: number = 1,
    order: string = 'NEWEST',
    year: number | null = null,
): Promise<WorkspaceTasksResult> => {
    const term = searchKeywords(q);
    if (!term.length) return { tasks: [], pagination: EMPTY_PAGE };
    await requireBlueprintDoer(blueprintId, employeeId);

    const revision = await getCacheRevision(WORKSPACE_DOER_SEARCH_REVISION_KEY);
    const { items, pagination } = await cacheAsideList({
        idsKey: WORKSPACE_SEARCH_IDS_KEY(blueprintId, employeeId, order, year, term.join(' '), revision),
        itemKey: WORKSPACE_TASK_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findPendingWorkspaceRows(blueprintId, employeeId, order, year);
            if (!rows.length) return { ids: [], rows };
            const doerTerms = await findWorkspaceSearchDoers(rows.map(({ id }) => id));
            const matched = rows.filter((row) => matchesWorkspaceTerm(row, term, doerTerms.get(row.id)));
            return { ids: matched.map((r) => r.id), rows: matched };
        },
        fetchMissing: findWorkspaceTasksByIds,
        shape: shapeWorkspaceTask,
    });

    return { tasks: await includeChoiceAccess(items, employeeId), pagination };
};

export const broadcastNewWorkspaceTasks = async (taskIds: string[]): Promise<void> => {
    if (taskIds.length === 0) return;
    try {
        const rows = await findWorkspaceTasksByIds(taskIds);
        rows.forEach((row) => {
            if (!row.row || !row.project || !row.blueprint || !row.step) return;
            emitToAll('chainlists:workspace:task:create', { task: shapeWorkspaceTask(row) });
        });
    } catch (e) {
        logger.warn(`[Workspace] Could not broadcast new tasks: ${(e as Error).message}`);
    }
};
