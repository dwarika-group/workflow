import { getCacheRevision } from 'config/cache.config';
import { checklistSearchKeywords } from 'util/checklistSearch';
import { searchProjectedRecords } from 'util/searchProjection';
import { workspaceSearchFields } from 'util/chainlistSearch';
import { TIMEZONE } from 'util/timezone.util';
import type { Prisma } from '@prisma/client';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { emitWorkspaceTaskEvent } from 'modules/chainlists/chainlists.socket';
import logger from 'util/logger.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    WORKSPACE_LIST_IDS_KEY,
    WORKSPACE_REVISION_KEY,
    WORKSPACE_SEARCH_IDS_KEY,
    WORKSPACE_DOER_SEARCH_REVISION_KEY,
} from './workspace.constants';
import { WORKSPACE_TASK_KEY } from 'modules/chainlists/timeline/timeline.constants';
import { isResolutionBlocked } from 'util/fileUpload.util';
import { readStepSettings } from 'util/settings.util';
import type { WorkspaceTaskRow } from './workspace.model';
import type { WorkspaceTasksResult } from './workspace.types';
import {
    findChooseDoerCandidates,
    findWorkspaceTasksForEmployee,
    findWorkspaceTasksByIds,
    findWorkspaceSearchDoers,
} from './workspace.model';
import {
    findPreviousStepState,
    findLastExecutedStepState,
    findEmployeeStepDoerSet,
} from 'modules/chainlists/timeline/timeline.model';
import { wasPreviousStepContinued } from 'modules/chainlists/timeline/timeline.service';
import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';
import { shapeWorkspaceTask } from './workspace.view';

const findChooseDoerTaskIds = async (
    employeeId: string,
    extraWhere?: Prisma.ChainlistRowTaskWhereInput,
): Promise<string[]> => {
    const candidates = await findChooseDoerCandidates(employeeId, extraWhere);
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

const getWorkspaceSearchFields = (t: WorkspaceTaskRow & { can_choose_doer: boolean }, doers?: string[]) => {
    const hasAttachments = ((t.attachments as TaskAttachment[] | null) ?? []).length > 0;
    const { setting_file_upload } = readStepSettings(t.step.settings);
    const availableResolutions = [
        ...(isResolutionBlocked(setting_file_upload, 'COMPLETED', hasAttachments) ? [] : ['Yes']),
        ...(isResolutionBlocked(setting_file_upload, 'CANCELLED', hasAttachments) ? [] : ['No']),
    ];
    return workspaceSearchFields(
        {
            serial_number: t.row.serial_number,
            form_data: t.row.form_data as Parameters<typeof workspaceSearchFields>[0]['form_data'],
            step_name: t.step.name,
            project_name: t.project.name,
            blueprint_name: t.blueprint.name,
            row_created_at: t.row.created_at,
            planned_at: t.planned_at,
            completed_at: t.completed_at,
            remarks: t.remarks,
            duration: t.step.duration,
            chooseDoer: t.can_choose_doer,
        },
        TIMEZONE,
        availableResolutions,
        doers ?? [],
    );
};

const compareWorkspaceOrder = (
    a: { id: string; planned_at: number | null },
    b: { id: string; planned_at: number | null },
    order: string,
) => {
    if ((a.planned_at === null) !== (b.planned_at === null)) return a.planned_at === null ? -1 : 1;
    const direction = order === 'OLDEST' ? 1 : -1;
    return direction * ((a.planned_at ?? 0) - (b.planned_at ?? 0)) || a.id.localeCompare(b.id);
};

const findWorkspaceRows = async (employeeId: string, order: string, includeCompleted: boolean) => {
    const [rows, chooseDoerIds] = await Promise.all([
        findWorkspaceTasksForEmployee(employeeId, includeCompleted),
        findChooseDoerTaskIds(employeeId),
    ]);
    const present = new Set(rows.map(({ id }) => id));
    const missingIds = chooseDoerIds.filter((id) => !present.has(id));
    const choiceRows = missingIds.length ? await findWorkspaceTasksByIds(missingIds) : [];
    const chooserIds = new Set(chooseDoerIds);
    return [...rows, ...choiceRows]
        .map((row) => ({ ...row, can_choose_doer: chooserIds.has(row.id) }))
        .sort((a, b) =>
            compareWorkspaceOrder(
                { id: a.id, planned_at: a.planned_at?.getTime() ?? null },
                { id: b.id, planned_at: b.planned_at?.getTime() ?? null },
                order,
            ),
        );
};

const fetchScopedWorkspaceTasks = async (employeeId: string, ids: string[]) => {
    const rows = await findWorkspaceTasksByIds(ids);
    const choiceIds = rows
        .filter((row) => !row.completed_at && readStepSettings(row.step.settings).setting_choose_doer)
        .map((row) => row.id);
    const allowed = new Set(choiceIds.length ? await findChooseDoerTaskIds(employeeId, { id: { in: choiceIds } }) : []);
    return rows.map((row) => ({ ...row, can_choose_doer: allowed.has(row.id) }));
};

export const fetchWorkspaceTasks = async (
    employeeId: string,
    page: number = 1,
    order: string = 'NEWEST',
): Promise<WorkspaceTasksResult> => {
    const workspaceRevision = await getCacheRevision(WORKSPACE_REVISION_KEY);

    const { items, pagination } = await cacheAsideList({
        idsKey: WORKSPACE_LIST_IDS_KEY(employeeId, order, workspaceRevision),
        itemKey: (id) => `${WORKSPACE_TASK_KEY(id)}:${employeeId}:${workspaceRevision}`,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const allRows = await findWorkspaceRows(employeeId, order, false);
            return { ids: allRows.map((r) => r.id), rows: allRows };
        },
        fetchMissing: (ids) => fetchScopedWorkspaceTasks(employeeId, ids),
        shape: (row) => ({ ...shapeWorkspaceTask(row), ...(row.can_choose_doer && { can_choose_doer: true }) }),
    });

    return { tasks: items, pagination };
};

export const queryWorkspaceTasks = async (
    q: string,
    employeeId: string,
    page: number = 1,
    order: string = 'NEWEST',
): Promise<WorkspaceTasksResult> => {
    const term = checklistSearchKeywords(q);
    if (!term.length) return { tasks: [], pagination: EMPTY_PAGE };
    const workspaceRevision = await getCacheRevision(WORKSPACE_REVISION_KEY);

    const revision = await getCacheRevision(WORKSPACE_DOER_SEARCH_REVISION_KEY);
    const { items, pagination } = await cacheAsideList({
        idsKey: WORKSPACE_SEARCH_IDS_KEY(WORKSPACE_LIST_IDS_KEY(employeeId, order, workspaceRevision), term, revision),
        itemKey: (id) => `${WORKSPACE_TASK_KEY(id)}:${employeeId}:${workspaceRevision}`,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const matched = await searchProjectedRecords(
                `chainlists:workspace:${employeeId}`,
                [workspaceRevision, revision],
                term,
                async () => {
                    const rows = await findWorkspaceRows(employeeId, 'NEWEST', true);
                    const doerTerms = rows.length
                        ? await findWorkspaceSearchDoers(rows.map(({ id }) => id))
                        : new Map();
                    return rows.map((row) => ({
                        record: { id: row.id, planned_at: row.planned_at?.getTime() ?? null },
                        fields: getWorkspaceSearchFields(row, doerTerms.get(row.id)),
                    }));
                },
            );
            matched.sort((a, b) => compareWorkspaceOrder(a, b, order));
            return { ids: matched.map(({ id }) => id), rows: [] };
        },
        fetchMissing: (ids) => fetchScopedWorkspaceTasks(employeeId, ids),
        shape: (row) => ({ ...shapeWorkspaceTask(row), ...(row.can_choose_doer && { can_choose_doer: true }) }),
    });

    return { tasks: items, pagination };
};

export const broadcastNewWorkspaceTasks = async (taskIds: string[]): Promise<void> => {
    if (taskIds.length === 0) return;
    try {
        const rows = await findWorkspaceTasksByIds(taskIds);
        await Promise.all(
            rows.map(async (row) => {
                if (!row.row || !row.project || !row.blueprint || !row.step) return;
                const doers = row.doer_id ? [row.doer_id] : row.step.doers.map(({ doer_id }) => doer_id);
                await emitWorkspaceTaskEvent(row.project_id, doers, 'chainlists:workspace:task:create', {
                    task: shapeWorkspaceTask(row),
                });
            }),
        );
    } catch (e) {
        logger.warn(`[Workspace] Could not broadcast new tasks: ${(e as Error).message}`);
    }
};
