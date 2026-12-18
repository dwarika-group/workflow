import { dropCachedItems } from 'util/cacheItems.util';
import { readTimelinePage } from './timeline.cache';
import { invalidateTimeline, invalidateWorkspace, invalidateWorkspaceTasks } from 'modules/chainlists/chainlists.cache';
import { searchKeywords } from 'util/searchMatch';
import { findTimelineSearchRows } from './timeline.search';
import { cacheAsideItems, paginateRows } from 'util/list.util';
import {
    PAGE_SIZE,
    TIMELINE_ITEM_KEY,
    TIMELINE_BLUEPRINT_ITEM_KEY,
    TIMELINE_OPTIONS_BLUEPRINTS_KEY,
    TIMELINE_OPTIONS_PROJECTS_KEY,
    TIMELINE_PROJECT_ITEM_KEY,
    TIMELINE_LIST_KEY,
    TIMELINE_SEARCH_KEY,
    MAX_ROWS_PER_PROJECT_BLUEPRINT,
} from './timeline.constants';
import { err } from 'util/errors.util';
import { queueChainlistFileDeletions, rowStoredFiles } from 'util/storage.util';
import { FREQUENCY_LABEL } from 'util/repeating.util';
import { buildLinkGraph, findReachableIds } from './timeline.reachability';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { findAccessibleBlueprintIds, projectOptionsWhere } from 'modules/chainlists/chainlists.model';
import { notifyDoers } from './timeline.notify';
import logger from 'util/logger.util';
import type { CascadeNotification, NewRowEvent } from './timeline.cascade';
import type { RowRow, TaskRow } from './timeline.model';
import type {
    ShapedNewRow,
    SpawnRowResult,
    SpawnRowProject,
    FormDataEntry,
    BlueprintListResult,
    TimelineOptionsResult,
    TimelineRowsResult,
} from './timeline.types';
import {
    createMissingTasks,
    createTimelineRowWithCascade,
    deleteTimelineRowWithReversal,
    findBlueprints,
    findBlueprintsSteps,
    findLinkEdges,
    findPreviousStepState,
    findProjectBase,
    findRowForRemove,
    isProjectAccessible,
    findProjects,
    findStepDoerIds,
    findTimelineRowsByProject,
    findTimelinePage,
    countProjectBlueprintRows,
} from './timeline.model';
import { shapeBlueprint, shapeProject, shapeRow, shapeTask } from './timeline.view';

const loadOptionBlueprints = () =>
    cacheAsideItems({
        idsKey: TIMELINE_OPTIONS_BLUEPRINTS_KEY,
        itemKey: TIMELINE_BLUEPRINT_ITEM_KEY,
        rebuild: () => findBlueprints({}, 'NEWEST'),
        fetchMissing: (ids) => findBlueprints({ id: { in: ids } }, 'NEWEST'),
        shape: shapeBlueprint,
    });

const loadOptionProjects = (isWrite: boolean, employeeId: string | null) =>
    cacheAsideItems({
        idsKey: TIMELINE_OPTIONS_PROJECTS_KEY(isWrite, employeeId),
        itemKey: TIMELINE_PROJECT_ITEM_KEY,
        rebuild: async () => findProjects(await projectOptionsWhere(isWrite, employeeId), 'NEWEST'),
        fetchMissing: (ids) => findProjects({ id: { in: ids } }, 'NEWEST'),
        shape: shapeProject,
    });

export const list = async (): Promise<BlueprintListResult> => ({ blueprints: await loadOptionBlueprints() });

export const fetchTimelineOptions = async (
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<TimelineOptionsResult> => {
    const [blueprints, projects] = await Promise.all([loadOptionBlueprints(), loadOptionProjects(isWrite, employeeId)]);
    return { blueprints, projects };
};

export type PreviousStepState = Awaited<ReturnType<typeof findPreviousStepState>>;

export const wasPreviousStepContinued = (previous: PreviousStepState, targetStepId: string): boolean => {
    if (!previous) return false;
    const { step } = previous;
    if (previous.planned_at === null) {
        if (!step.setting_choose_doer || previous.cancelled_at === null || previous.doer_id !== null) return false;
        if (step.setting_async_mode) return true;
        return (
            step.setting_skip_action === 'CONTINUE_NEXT' ||
            (step.setting_skip_action === 'CONTINUE_JUMP' && step.setting_skip_jump_step_id === targetStepId)
        );
    }
    if (step.setting_async_mode) return true;
    if (previous.completed_at !== null) {
        return (
            step.setting_yes_action === 'CONTINUE_NEXT' ||
            (step.setting_yes_action === 'CONTINUE_JUMP' && step.setting_yes_jump_step_id === targetStepId)
        );
    }
    if (previous.cancelled_at !== null) {
        return (
            step.setting_no_action === 'CONTINUE_NEXT' ||
            (step.setting_no_action === 'CONTINUE_JUMP' && step.setting_no_jump_step_id === targetStepId)
        );
    }
    return false;
};

export const shapeNewRow = ({ project_id, row }: NewRowEvent): ShapedNewRow => ({
    project_id,
    blueprint_id: row.blueprint_id,
    row: shapeRow(row),
});

export const sendLinkNotification = (notify: CascadeNotification): void => {
    notifyDoers(notify).catch((e: Error) => logger.error(`[ChainlistJob] notifyDoers failed: ${e.message}`));
};

export const collectAnalyzeEmployeeIds = async (
    shapedTasks: { planned_at: Date | null; chosen_doer_id: string | null; step_id: string }[],
): Promise<string[]> => {
    const active = shapedTasks.filter((t) => t.planned_at !== null);
    const ids = new Set<string>();
    const stepIdsNeedingDoers = new Set<string>();

    for (const t of active) {
        if (t.chosen_doer_id) ids.add(t.chosen_doer_id);
        else stepIdsNeedingDoers.add(t.step_id);
    }

    if (stepIdsNeedingDoers.size > 0) {
        const steps = await findStepDoerIds([...stepIdsNeedingDoers]);
        for (const step of steps) {
            for (const d of step.doers) ids.add(d.doer_id);
        }
    }

    return [...ids];
};

export const invalidateWorkspaceCaches = async (blueprintIds: string[]): Promise<void> => {
    if (blueprintIds.length === 0) return;
    await invalidateWorkspace();
};

export { invalidateTimeline };

export const removeRow = async (
    id: string,
    projectId?: string,
): Promise<{ project_id: string; blueprint_id: string; updatedTasks: TaskRow[] } | null> => {
    const row = await findRowForRemove(id);
    if (!row) return null;
    if (projectId && row.project_id !== projectId) throw err('Row no longer exists.', 409);

    const files = rowStoredFiles(row);
    const taskIds = row.tasks.map((t) => t.id);

    const affectedEmployees = await collectAnalyzeEmployeeIds(
        row.tasks.map((task) => ({
            ...task,
            chosen_doer_id: task.doer_id,
        })),
    );
    const updatedTasks = await deleteTimelineRowWithReversal(row);
    if (!updatedTasks) return null;

    await Promise.all([
        ...affectedEmployees.map(invalidateAnalyze),
        invalidateTimeline(row.project_id),
        dropCachedItems(TIMELINE_ITEM_KEY, [row.id]),
        queueChainlistFileDeletions(files),
        invalidateWorkspaceTasks(taskIds),
        invalidateWorkspaceCaches([row.blueprint_id]),
    ]);

    return { project_id: row.project_id, blueprint_id: row.blueprint_id, updatedTasks };
};

const resolveReachableBlueprintIds = async (rootBlueprintId: string): Promise<string[]> => {
    const edges = await findLinkEdges();
    return findReachableIds(buildLinkGraph(edges), rootBlueprintId);
};

const resolveTargetBlueprintIds = async (
    project: { blueprint_id: string },
    blueprintId: string | undefined,
): Promise<{ reachable: string[]; target: string[] }> => {
    const reachable = await resolveReachableBlueprintIds(project.blueprint_id);
    if (!blueprintId) return { reachable, target: reachable };
    if (!reachable.includes(blueprintId)) throw err('Blueprint not reachable from project.', 404);
    return { reachable, target: [blueprintId] };
};

const filterAccessibleBlueprintIds = async (
    reachable: string[],
    target: string[],
    blueprintId: string | undefined,
    employeeId: string | null,
): Promise<string[]> => {
    const allowedIds = new Set(await findAccessibleBlueprintIds(employeeId!));
    const isFamilyDoer = reachable.some((id) => allowedIds.has(id));
    if (blueprintId) {
        if (!isFamilyDoer) throw err('Access denied for this action.', 403);
        return target;
    }
    return isFamilyDoer ? target : [];
};

const backfillMissingTasks = async (
    rows: RowRow[],
    stepIds: string[],
    projectId: string,
    blueprintId: string,
): Promise<void> => {
    if (rows.length === 0 || stepIds.length === 0) return;
    const missing: { row_id: string; project_id: string; blueprint_id: string; step_id: string; planned_at: null }[] =
        [];
    for (const row of rows) {
        const existingStepIds = new Set(row.tasks.map((t) => t.step_id));
        for (const stepId of stepIds) {
            if (!existingStepIds.has(stepId)) {
                missing.push({
                    row_id: row.id,
                    project_id: projectId,
                    blueprint_id: blueprintId,
                    step_id: stepId,
                    planned_at: null,
                });
            }
        }
    }
    if (missing.length === 0) return;
    const created = await createMissingTasks(missing);
    for (const task of created) {
        const row = rows.find((r) => r.id === task.row_id);
        if (row) row.tasks.push(task);
    }
    for (const row of rows) row.tasks.sort((a, b) => stepIds.indexOf(a.step_id) - stepIds.indexOf(b.step_id));
};

const resolveVisibleBlueprintIds = async (
    projectId: string,
    blueprintId: string | undefined,
    isWrite: boolean,
    employeeId: string | null,
): Promise<string[]> => {
    const project = await findProjectBase(projectId);
    if (!project) throw err('Project could not be found.', 404);
    if (!(await isProjectAccessible(projectId, await projectOptionsWhere(isWrite, employeeId)))) {
        throw err('Access denied for this action.', 403);
    }

    const { reachable, target } = await resolveTargetBlueprintIds(project, blueprintId);
    return isWrite ? target : filterAccessibleBlueprintIds(reachable, target, blueprintId, employeeId);
};

export const fetchTimelineRows = async (
    projectId: string,
    blueprintId: string | undefined,
    page: number = 1,
    isWrite: boolean = true,
    employeeId: string | null = null,
    order: string = 'NEWEST',
): Promise<TimelineRowsResult> => {
    const blueprintIds = await resolveVisibleBlueprintIds(projectId, blueprintId, isWrite, employeeId);
    if (blueprintIds.length === 0) return { blueprints: [] };

    const targetPage = blueprintId ? page : 1;
    const filters = { projectId, blueprintId, order, visibleBlueprintIds: [...blueprintIds].sort(), page: targetPage };
    return cacheTimelineRows(TIMELINE_LIST_KEY(filters), targetPage, () =>
        buildTimelineRows(projectId, blueprintIds, targetPage, order),
    );
};

const cacheTimelineRows = readTimelinePage;

const buildTimelineRows = async (
    projectId: string,
    blueprintIds: string[],
    page: number,
    order: string,
): Promise<TimelineRowsResult> => {
    const blueprintsSteps = await findBlueprintsSteps(blueprintIds);
    const stepsByBlueprint = new Map(
        blueprintsSteps.map((blueprint) => [blueprint.id, blueprint.steps.map(({ id }) => id)]),
    );
    const blueprints = await Promise.all(
        blueprintIds.map(async (id) => {
            const { rows, pagination } = await findTimelinePage(projectId, id, order, page, PAGE_SIZE);
            await backfillMissingTasks(rows, stepsByBlueprint.get(id) ?? [], projectId, id);
            return { blueprint_id: id, rows: rows.map(shapeRow), pagination };
        }),
    );
    return { blueprints };
};

export const queryTimelineRows = async (
    projectId: string,
    q: string,
    blueprintId: string | undefined,
    page: number = 1,
    order: string = 'NEWEST',
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<TimelineRowsResult> => {
    const term = searchKeywords(q);
    if (!term.length) return { blueprints: [] };

    const blueprintIds = await resolveVisibleBlueprintIds(projectId, blueprintId, isWrite, employeeId);
    if (blueprintIds.length === 0) return { blueprints: [] };

    const targetPage = blueprintId ? page : 1;
    const filters = { projectId, blueprintId, order, visibleBlueprintIds: [...blueprintIds].sort(), page: targetPage };
    return cacheTimelineRows(TIMELINE_SEARCH_KEY(filters, term), targetPage, async () => {
        const matching = await findTimelineSearchRows(projectId, blueprintIds, term, order);
        const rowsByBlueprint = new Map<string, typeof matching>(blueprintIds.map((id) => [id, []]));
        for (const row of matching) rowsByBlueprint.get(row.blueprint_id)?.push(row);
        const pages = blueprintIds.map((id) => ({
            blueprint_id: id,
            ...paginateRows(rowsByBlueprint.get(id) ?? [], targetPage, (row) => row.id),
        }));
        const ids = pages.flatMap(({ items }) => items);
        const rows = ids.length ? await findTimelineRowsByProject(projectId, blueprintIds, { id: { in: ids } }) : [];
        const byId = new Map(rows.map((row) => [row.id, shapeRow(row)]));
        const blueprints = pages.map(({ blueprint_id, items, pagination }) => ({
            blueprint_id,
            rows: items.flatMap((id) => {
                const row = byId.get(id);
                return row ? [row] : [];
            }),
            pagination,
        }));
        return { blueprints };
    });
};

interface SpawnRowOptions {
    formData?: Prisma_JsonValue;
    repeatingName?: string | null;
    repeatingFrequency?: string | null;
    baseTime?: Date | null;
    serialNumberOverride?: number | null;
    submissionMode?: 'internal' | 'external';
}
type Prisma_JsonValue = FormDataEntry[] | { type: string; label: string; data: string | string[] }[];

export const spawnRow = async (
    project: SpawnRowProject,
    {
        formData = [],
        repeatingName = null,
        repeatingFrequency = null,
        baseTime = null,
        serialNumberOverride = null,
        submissionMode,
    }: SpawnRowOptions,
): Promise<SpawnRowResult> => {
    const finalFormData = repeatingName
        ? [
              {
                  type: 'text',
                  label: 'Frequency',
                  data: FREQUENCY_LABEL[repeatingFrequency as keyof typeof FREQUENCY_LABEL] ?? repeatingFrequency,
              },
              { type: 'text', label: 'Name', data: repeatingName },
              ...formData,
          ]
        : formData;

    const rowCount = await countProjectBlueprintRows(project.id, project.blueprint_id);
    if (rowCount >= MAX_ROWS_PER_PROJECT_BLUEPRINT) {
        throw err('Blueprint entry limit reached.', 409);
    }

    const { row, notifications, newRows, startNumberPopped, updatedTasks } = await createTimelineRowWithCascade({
        project_id: project.id,
        project_name: project.name,
        blueprint_id: project.blueprint_id,
        blueprint_name: project.blueprint.name,
        steps: project.blueprint.steps,
        baseTime: baseTime ?? new Date(),
        formData: finalFormData,
        serialNumberOverride,
        submissionMode,
    });
    await invalidateTimeline(project.id);

    if (startNumberPopped) {
        const { broadcastProjectUpdate } = await import('modules/pipelines/projects/projects.service');
        await broadcastProjectUpdate(project.id);
    }

    notifications.forEach(sendLinkNotification);

    const shapedNewRows = newRows.map(shapeNewRow);
    const analyzeCandidates = [...row.tasks.map(shapeTask), ...shapedNewRows.flatMap((nr) => nr.row.points)];
    const analyzeEmployeeIds = await collectAnalyzeEmployeeIds(analyzeCandidates);
    await Promise.all([
        ...analyzeEmployeeIds.map((id) => invalidateAnalyze(id)),
        invalidateWorkspaceCaches(analyzeCandidates.map((t) => t.blueprint_id)),
    ]);

    return { row, newRows, updatedTasks };
};
