import { redisRecord } from 'config/redisRecord.config';
import { REMINDER_CHAINLIST_REVISION, REMINDER_CHAINLIST_TASKS_REVISION } from 'modules/checklists/reminder.constants';
import { redis, jitter, singleFlight, scanKeys, getCacheRevision } from 'config/cache.config';
import { buildYearWhere, paginate } from 'util/search.util';
import { paginateRows } from 'util/list.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    BLUEPRINTS_LIST_KEY,
    PROJECTS_ALL_KEY,
    TIMELINE_BLUEPRINT_REVISION_KEY,
    TIMELINE_PROJECT_REVISION_KEY,
    TIMELINE_LIST_KEY,
    TIMELINE_SEARCH_KEY,
    TIMELINE_LIST_TTL,
    WORKSPACE_INVALIDATE_PATTERN,
    WORKSPACE_TASK_KEY,
    MAX_ROWS_PER_PROJECT_BLUEPRINT,
} from './timeline.constants';
import { err } from 'util/errors.util';
import { deleteAllChainlistFiles, formAttachmentUrls } from 'util/storage.util';
import { FREQUENCY_LABEL } from 'util/repeating.util';
import { buildLinkGraph, buildFamilyGraph, isReachable, findReachableIds } from './timeline.reachability';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { findAccessibleBlueprintIds, projectDoerListWhere } from 'modules/chainlists/chainlists.model';
import { notifyDoers } from './timeline.notify';
import logger from 'util/logger.util';
import { effectiveStepDuration } from './timeline.cascade';
import type { CascadeNotification, NewRowEvent } from './timeline.cascade';
import type { RowRow, TaskRow } from './timeline.model';
import type {
    ShapedBlueprint,
    ShapedProject,
    ShapedNewRow,
    SpawnRowResult,
    SpawnRowProject,
    FormDataEntry,
    BlueprintListResult,
    ProjectListResult,
    TimelineOptionsResult,
    TimelineRowsResult,
    TaskAttachment,
} from './timeline.types';
import {
    compareRowsByOrder,
    createMissingTasks,
    createTimelineRowWithCascade,
    deleteTimelineRowWithReversal,
    findBlueprints,
    findBlueprintsSteps,
    findLinkEdges,
    findPendingRowsByProject,
    findPreviousStepState,
    findProjectBase,
    findRowForRemove,
    isProjectAccessible,
    findProjects,
    findStepDoerIds,
    findTimelineRowsByProject,
    countProjectBlueprintRows,
} from './timeline.model';
import { shapeBlueprint, shapeProject, shapeRow, shapeTask } from './timeline.view';

export const list = async (): Promise<BlueprintListResult> => {
    const cached = await redisRecord.get(BLUEPRINTS_LIST_KEY);
    if (cached) return { blueprints: JSON.parse(cached) as ShapedBlueprint[] };

    const blueprints = await singleFlight(BLUEPRINTS_LIST_KEY, async () => {
        const rows = await findBlueprints({}, 'NEWEST');
        const shaped = rows.map(shapeBlueprint);
        await redisRecord.set(BLUEPRINTS_LIST_KEY, shaped, jitter(REDIS_TTL));
        return shaped;
    });

    return { blueprints };
};

const listAllProjects = async (): Promise<ProjectListResult> => {
    const cached = await redisRecord.get(PROJECTS_ALL_KEY);
    if (cached) return { projects: JSON.parse(cached) as ShapedProject[] };

    const projects = await singleFlight(PROJECTS_ALL_KEY, async () => {
        const rows = await findProjects({}, 'NEWEST');
        const shaped = rows.map(shapeProject);
        await redisRecord.set(PROJECTS_ALL_KEY, shaped, jitter(REDIS_TTL));
        return shaped;
    });

    return { projects };
};

export const fetchTimelineOptions = async (
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<TimelineOptionsResult> => {
    const [{ blueprints }, projects] = await Promise.all([
        list(),
        isWrite
            ? listAllProjects().then((r) => r.projects)
            : projectDoerListWhere(employeeId!)
                  .then((where) => findProjects(where, 'NEWEST'))
                  .then((rows) => rows.map(shapeProject)),
    ]);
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
    const uniqueIds = [...new Set(blueprintIds)];
    if (uniqueIds.length === 0) return;
    const edges = await findLinkEdges();
    const graph = buildFamilyGraph(edges);
    const familyIds = new Set(uniqueIds.flatMap((id) => findReachableIds(graph, id)));
    const keyLists = await Promise.all([...familyIds].map((id) => scanKeys(WORKSPACE_INVALIDATE_PATTERN(id))));
    const keys = keyLists.flat();
    if (keys.length > 0) await redis.del(...keys);
};

export const invalidateTimeline = (projectId: string) => redis.del(TIMELINE_PROJECT_REVISION_KEY(projectId));

export const removeRow = async (
    id: string,
): Promise<{ project_id: string; blueprint_id: string; updatedTasks: TaskRow[] }> => {
    const row = await findRowForRemove(id);
    if (!row) throw err('Row could not be found.', 404);

    const formUrls = formAttachmentUrls(row.form_data);
    const taskFileUrls = row.tasks
        .flatMap((t) => (t.attachments as TaskAttachment[] | null) ?? [])
        .filter((a) => a.type !== 'location')
        .map((a) => a.url);
    const taskIds = row.tasks.map((t) => t.id);

    const updatedTasks = await deleteTimelineRowWithReversal(row);

    await Promise.all([
        redis.del(REMINDER_CHAINLIST_REVISION),
        invalidateTimeline(row.project_id),
        deleteAllChainlistFiles('form', formUrls),
        deleteAllChainlistFiles('task', taskFileUrls),
        taskIds.length > 0 ? redis.del(...taskIds.map((taskId) => WORKSPACE_TASK_KEY(taskId))) : Promise.resolve(),
        invalidateWorkspaceCaches([row.blueprint_id]),
    ]);

    return { project_id: row.project_id, blueprint_id: row.blueprint_id, updatedTasks };
};

const mergeRowsByOrder = (rows: RowRow[], order: string): RowRow[] => {
    const byId = new Map(rows.map((r) => [r.id, r]));
    return [...byId.values()].sort(compareRowsByOrder(order));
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

const paginateAndBackfillRows = async (
    rows: RowRow[],
    page: number,
    stepIds: string[],
    projectId: string,
    blueprintId: string,
) => {
    const { pageIds, safePage, total_pages } = paginate(
        rows.map((r) => r.id),
        page,
        PAGE_SIZE,
    );
    const idSet = new Set(pageIds);
    const pageRows = rows.filter((r) => idSet.has(r.id));
    await backfillMissingTasks(pageRows, stepIds, projectId, blueprintId);
    return {
        rows: pageRows.map(shapeRow),
        pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages },
    };
};

const resolveVisibleBlueprintIds = async (
    projectId: string,
    blueprintId: string | undefined,
    isWrite: boolean,
    employeeId: string | null,
): Promise<string[]> => {
    const project = await findProjectBase(projectId);
    if (!project) throw err('Project could not be found.', 404);
    if (!isWrite && !(await isProjectAccessible(projectId, await projectDoerListWhere(employeeId!)))) {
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
    year: number | null = null,
): Promise<TimelineRowsResult> => {
    const blueprintRevision = await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY);
    const blueprintIds = await resolveVisibleBlueprintIds(projectId, blueprintId, isWrite, employeeId);
    if (blueprintIds.length === 0) return { blueprints: [] };

    const projectRevision = await getCacheRevision(TIMELINE_PROJECT_REVISION_KEY(projectId));
    const targetPage = blueprintId ? page : 1;
    const key = TIMELINE_LIST_KEY(projectId, blueprintId, order, year, targetPage, blueprintRevision, projectRevision);
    return cacheTimelineRows(key, targetPage, () =>
        buildTimelineRows(projectId, blueprintIds, targetPage, order, year),
    );
};

const cacheTimelineRows = async (key: string, targetPage: number, load: () => Promise<TimelineRowsResult>) => {
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as TimelineRowsResult;

    return singleFlight(key, async () => {
        const result = await load();
        if (result.blueprints.every(({ pagination }) => pagination.current_page === targetPage)) {
            await redisRecord.set(key, result, jitter(TIMELINE_LIST_TTL));
        }
        return result;
    });
};

const buildTimelineRows = async (
    projectId: string,
    blueprintIds: string[],
    page: number,
    order: string,
    year: number | null,
): Promise<TimelineRowsResult> => {
    const [blueprintsSteps, yearRows, pendingRows] = await Promise.all([
        findBlueprintsSteps(blueprintIds),
        findTimelineRowsByProject(projectId, blueprintIds, buildYearWhere(year), order),
        year ? findPendingRowsByProject(projectId, blueprintIds) : Promise.resolve([]),
    ]);
    const merged = year ? mergeRowsByOrder([...yearRows, ...pendingRows], order) : yearRows;

    const stepsByBlueprint = new Map(blueprintsSteps.map((b) => [b.id, b.steps.map((s) => s.id)]));
    const rowsByBlueprint = new Map<string, RowRow[]>(blueprintIds.map((id) => [id, []]));
    for (const row of merged) rowsByBlueprint.get(row.blueprint_id)?.push(row);

    const blueprints = await Promise.all(
        blueprintIds.map(async (id) => {
            const { rows, pagination } = await paginateAndBackfillRows(
                rowsByBlueprint.get(id) ?? [],
                page,
                stepsByBlueprint.get(id) ?? [],
                projectId,
                id,
            );
            return { blueprint_id: id, rows, pagination };
        }),
    );

    return { blueprints };
};

const matchesRowTerm = (row: Pick<RowRow, 'serial_number' | 'form_data'>, term: string): boolean => {
    if (String(row.serial_number).includes(term)) return true;
    return ((row.form_data ?? []) as FormDataEntry[]).some((f) => {
        const data = f?.data;
        if (Array.isArray(data)) return data.some((d) => String(d).toLowerCase().includes(term));
        return String(data ?? '')
            .toLowerCase()
            .includes(term);
    });
};

export const queryTimelineRows = async (
    projectId: string,
    q: string,
    blueprintId: string | undefined,
    page: number = 1,
    order: string = 'NEWEST',
    year: number | null = null,
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<TimelineRowsResult> => {
    const term = q.trim().toLowerCase();
    if (!term) return { blueprints: [] };

    const blueprintRevision = await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY);
    const blueprintIds = await resolveVisibleBlueprintIds(projectId, blueprintId, isWrite, employeeId);
    if (blueprintIds.length === 0) return { blueprints: [] };

    const projectRevision = await getCacheRevision(TIMELINE_PROJECT_REVISION_KEY(projectId));
    const targetPage = blueprintId ? page : 1;
    const listKey = TIMELINE_LIST_KEY(
        projectId,
        blueprintId,
        order,
        year,
        targetPage,
        blueprintRevision,
        projectRevision,
    );
    return cacheTimelineRows(TIMELINE_SEARCH_KEY(listKey, term), targetPage, async () => {
        const allRows = await findTimelineRowsByProject(projectId, blueprintIds, buildYearWhere(year), order);
        const rowsByBlueprint = new Map<string, RowRow[]>(blueprintIds.map((id) => [id, []]));
        for (const row of allRows) {
            if (matchesRowTerm(row, term)) rowsByBlueprint.get(row.blueprint_id)?.push(row);
        }

        const blueprints = blueprintIds.map((id) => {
            const { items, pagination } = paginateRows(rowsByBlueprint.get(id) ?? [], targetPage, shapeRow);
            return { blueprint_id: id, rows: items, pagination };
        });
        return { blueprints };
    });
};

interface SpawnRowOptions {
    formData?: Prisma_JsonValue;
    repeatingName?: string | null;
    repeatingFrequency?: string | null;
    baseTime?: Date | null;
    serialNumberOverride?: number | null;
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
    }: SpawnRowOptions,
): Promise<SpawnRowResult> => {
    const firstStep = project.blueprint.steps[0]!;
    const base = baseTime ?? new Date();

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

    const plannedAt = new Date(base.getTime() + effectiveStepDuration(firstStep, finalFormData) * 60000);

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
        plannedAt,
        formData: finalFormData,
        serialNumberOverride,
    });
    await invalidateTimeline(project.id);

    if (startNumberPopped) {
        const { broadcastProjectUpdate } = require('modules/pipelines/projects/projects.service') as {
            broadcastProjectUpdate: (id: string) => Promise<void>;
        };
        await broadcastProjectUpdate(project.id);
    }

    notifications.forEach(sendLinkNotification);

    const shapedNewRows = newRows.map(shapeNewRow);
    const analyzeCandidates = [...row.tasks.map(shapeTask), ...shapedNewRows.flatMap((nr) => nr.row.points)];
    const analyzeEmployeeIds = await collectAnalyzeEmployeeIds(analyzeCandidates);
    await Promise.all([
        ...analyzeEmployeeIds.map((id) => invalidateAnalyze(id)),
        analyzeEmployeeIds.length > 0
            ? redis.del(...analyzeEmployeeIds.map(REMINDER_CHAINLIST_TASKS_REVISION))
            : Promise.resolve(),
        invalidateWorkspaceCaches(analyzeCandidates.map((t) => t.blueprint_id)),
    ]);

    return { row, newRows, updatedTasks };
};
