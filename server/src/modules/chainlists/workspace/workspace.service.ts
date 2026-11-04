import { buildYearWhere, getDateTokens, matchesAny } from 'util/search.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { emitToAll } from 'core/emitter';
import logger from 'util/logger.util';
import { REDIS_TTL, PAGE_SIZE, WORKSPACE_LIST_IDS_KEY, WORKSPACE_SEARCH_IDS_KEY } from './workspace.constants';
import { WORKSPACE_TASK_KEY } from 'modules/chainlists/timeline/timeline.constants';
import { err } from 'util/errors.util';
import { isResolutionBlocked } from 'util/fileUpload.util';
import { readStepSettings } from 'util/settings.util';
import type { WorkspaceTaskRow } from './workspace.model';
import type { WorkspaceTasksResult } from './workspace.types';
import {
    findChooseDoerCandidates,
    findChosenDoerIds,
    findPendingTasksForBlueprints,
    findWorkspaceTasksByIds,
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
import { shapeBroadcastWorkspaceTask, shapeWorkspaceTask } from './workspace.view';

const requireBlueprintDoer = async (blueprintId: string, employeeId: string): Promise<void> => {
    const visibleRootIds = await findVisibleRootBlueprintIds(employeeId);
    if (!visibleRootIds.includes(blueprintId)) throw err('Not assigned to blueprint.', 403);
};

const resolveDescendantBlueprintIds = async (rootBlueprintId: string): Promise<string[]> => {
    const edges = await findLinkEdges();
    return findReachableIds(buildLinkGraph(edges), rootBlueprintId);
};

const findChooseDoerPendingRows = async (blueprintIds: string[], employeeId: string): Promise<WorkspaceTaskRow[]> => {
    const candidates = await findChooseDoerCandidates(blueprintIds, employeeId);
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
            } => !!entry.previous && wasPreviousStepContinued(entry.previous, entry.candidate.step.id),
        );

    const lastExecutedStates = await Promise.all(
        continued.map((entry) => findLastExecutedStepState(entry.candidate.row_id, entry.candidate.step.position)),
    );
    const deciders = continued.map((entry, i) => lastExecutedStates[i] ?? entry.previous);
    const doerStepIds = await findEmployeeStepDoerSet(
        deciders.filter((decider) => !decider.doer_id).map((decider) => decider.step_id),
        employeeId,
    );
    const authorizedIds = continued
        .filter((_, i) => {
            const decider = deciders[i]!;
            return decider.doer_id ? decider.doer_id === employeeId : doerStepIds.has(decider.step_id);
        })
        .map((entry) => entry.candidate.id);

    return authorizedIds.length > 0 ? findWorkspaceTasksByIds(authorizedIds) : [];
};

const matchesRowTerm = (row: WorkspaceTaskRow['row'], term: string): boolean => {
    if (String(row.serial_number).includes(term)) return true;
    return ((row.form_data ?? []) as { label: string; data: string | string[] }[]).some((f) => {
        const data = f?.data;
        if (Array.isArray(data)) return data.some((d) => String(d).toLowerCase().includes(term));
        return String(data ?? '')
            .toLowerCase()
            .includes(term);
    });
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

const matchesWorkspaceTerm = (t: WorkspaceTaskRow, term: string): boolean => {
    if (matchesRowTerm(t.row, term)) return true;
    const hasAttachments = ((t.attachments as TaskAttachment[] | null) ?? []).length > 0;
    const { setting_file_upload } = readStepSettings(t.step.settings);
    const availableResolutions = [
        ...(isResolutionBlocked(setting_file_upload, 'COMPLETED', hasAttachments) ? [] : ['Yes']),
        ...(isResolutionBlocked(setting_file_upload, 'CANCELLED', hasAttachments) ? [] : ['No']),
    ];
    return matchesAny(
        term,
        t.planned_at ? getDateTokens(t.planned_at) : [],
        formatDurationTerm(t.step.duration),
        availableResolutions,
        t.step.name,
        t.project.name,
        t.blueprint.name,
    );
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
            const blueprintIds = await resolveDescendantBlueprintIds(blueprintId);
            const [rows, chooseDoerRows] = await Promise.all([
                findPendingTasksForBlueprints(blueprintIds, employeeId, buildYearWhere(year, 'planned_at'), order),
                findChooseDoerPendingRows(blueprintIds, employeeId),
            ]);
            const allRows = [...chooseDoerRows, ...rows];
            return { ids: allRows.map((r) => r.id), rows: allRows };
        },
        fetchMissing: findWorkspaceTasksByIds,
        shape: shapeWorkspaceTask,
    });

    return { tasks: items, pagination };
};

export const queryWorkspaceTasks = async (
    blueprintId: string,
    q: string,
    employeeId: string,
    page: number = 1,
    order: string = 'NEWEST',
    year: number | null = null,
): Promise<WorkspaceTasksResult> => {
    const term = q.trim().toLowerCase();
    if (!term) return { tasks: [], pagination: EMPTY_PAGE };
    await requireBlueprintDoer(blueprintId, employeeId);

    const { items, pagination } = await cacheAsideList({
        idsKey: WORKSPACE_SEARCH_IDS_KEY(blueprintId, employeeId, order, year, term),
        itemKey: WORKSPACE_TASK_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const blueprintIds = await resolveDescendantBlueprintIds(blueprintId);
            const [rows, chooseDoerRows] = await Promise.all([
                findPendingTasksForBlueprints(blueprintIds, employeeId, buildYearWhere(year, 'planned_at'), order),
                findChooseDoerPendingRows(blueprintIds, employeeId),
            ]);
            const matched = [...chooseDoerRows, ...rows].filter((r) => matchesWorkspaceTerm(r, term));
            return { ids: matched.map((r) => r.id), rows: matched };
        },
        fetchMissing: findWorkspaceTasksByIds,
        shape: shapeWorkspaceTask,
    });

    return { tasks: items, pagination };
};

export const broadcastNewWorkspaceTasks = async (taskIds: string[]): Promise<void> => {
    if (taskIds.length === 0) return;
    try {
        const [rows, chosenDoerRows] = await Promise.all([
            findWorkspaceTasksByIds(taskIds),
            findChosenDoerIds(taskIds),
        ]);
        const chosenDoerById = new Map(chosenDoerRows.map((t) => [t.id, t.doer_id]));
        rows.forEach((row) => {
            if (!row.row || !row.project || !row.blueprint || !row.step) return;
            const task = shapeBroadcastWorkspaceTask(row, chosenDoerById.get(row.id) ?? null);
            emitToAll('chainlists:workspace:task:create', { task });
        });
    } catch (e) {
        logger.warn(`[Workspace] Could not broadcast new tasks: ${(e as Error).message}`);
    }
};
