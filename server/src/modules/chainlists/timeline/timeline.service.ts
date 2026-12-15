import {
    WORKSPACE_DOER_SEARCH_REVISION_KEY,
    WORKSPACE_REVISION_KEY,
} from 'modules/chainlists/workspace/workspace.constants';
import { redisRecord } from 'config/redisRecord.config';
import { REMINDER_CHAINLIST_REVISION, REMINDER_CHAINLIST_TASKS_REVISION } from 'modules/checklists/reminder.constants';
import { redis, jitter, singleFlight, getCacheRevision } from 'config/cache.config';
import { searchKeywords } from 'util/searchMatch';
import { searchProjectedRecords } from 'util/searchProjection';
import {
    chainlistTimestampSearchFields,
    formResponseSearchFields,
    formLinkLabelSearchFields,
    serialSearchFields,
    stepSummarySearchFields,
} from 'util/chainlistSearch';
import { TIMEZONE } from 'util/timezone.util';
import { PROJECT_LIST_REVISION_KEY } from 'modules/pipelines/projects/projects.constants';
import { paginateRows } from 'util/list.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    BLUEPRINTS_LIST_KEY,
    TIMELINE_BLUEPRINT_REVISION_KEY,
    TIMELINE_PROJECT_REVISION_KEY,
    TIMELINE_LIST_KEY,
    TIMELINE_SEARCH_KEY,
    TIMELINE_LIST_TTL,
    WORKSPACE_TASK_KEY,
    MAX_ROWS_PER_PROJECT_BLUEPRINT,
} from './timeline.constants';
import { err } from 'util/errors.util';
import { queueChainlistFileDeletions, formAttachmentUrls } from 'util/storage.util';
import { FREQUENCY_LABEL } from 'util/repeating.util';
import { buildLinkGraph, isReachable, findReachableIds } from './timeline.reachability';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { findAccessibleBlueprintIds, projectOptionsWhere } from 'modules/chainlists/chainlists.model';
import { notifyDoers } from './timeline.notify';
import logger from 'util/logger.util';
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
    TimelineOptionsResult,
    TimelineRowsResult,
    TaskAttachment,
} from './timeline.types';
import {
    createMissingTasks,
    createTimelineRowWithCascade,
    deleteTimelineRowWithReversal,
    findBlueprints,
    findBlueprintsSteps,
    findLinkEdges,
    findTimelineSearchEmployees,
    findPreviousStepState,
    findProjectBase,
    findRowForRemove,
    isProjectAccessible,
    findProjects,
    findStepDoerIds,
    findTimelineSearchSteps,
    findTimelineRowsByProject,
    findTimelinePage,
    countProjectBlueprintRows,
} from './timeline.model';
import { shapeBlueprint, shapeProject, shapeRow, shapeTask } from './timeline.view';

export const list = async (): Promise<BlueprintListResult> => {
    const key = `${BLUEPRINTS_LIST_KEY}:${await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY)}`;
    const cached = await redisRecord.get(key);
    if (cached) return { blueprints: JSON.parse(cached) as ShapedBlueprint[] };

    const blueprints = await singleFlight(key, async () => {
        const rows = await findBlueprints({}, 'NEWEST');
        const shaped = rows.map(shapeBlueprint);
        await redisRecord.set(key, shaped, jitter(REDIS_TTL));
        return shaped;
    });

    return { blueprints };
};

export const fetchTimelineOptions = async (
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<TimelineOptionsResult> => {
    const loadProjects = async () => {
        const [projectRevision, blueprintRevision] = await Promise.all([
            getCacheRevision(PROJECT_LIST_REVISION_KEY),
            getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY),
        ]);
        const key = `chainlists:timeline:options:access:v3:${isWrite ? 'write' : 'read'}:${employeeId}:${projectRevision}:${blueprintRevision}`;
        const cached = await redisRecord.get(key);
        if (cached) return JSON.parse(cached) as ShapedProject[];
        return singleFlight(key, async () => {
            const rows = await findProjects(await projectOptionsWhere(isWrite, employeeId), 'NEWEST');
            const projects = rows.map(shapeProject);
            await redisRecord.set(key, projects, jitter(REDIS_TTL));
            return projects;
        });
    };
    const [{ blueprints }, projects] = await Promise.all([list(), loadProjects()]);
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
    await redis.del(WORKSPACE_REVISION_KEY);
};

export const invalidateTimeline = (projectId: string) => redis.del(TIMELINE_PROJECT_REVISION_KEY(projectId));

export const removeRow = async (
    id: string,
    projectId?: string,
): Promise<{ project_id: string; blueprint_id: string; updatedTasks: TaskRow[] } | null> => {
    const row = await findRowForRemove(id);
    if (!row) return null;
    if (projectId && row.project_id !== projectId) throw err('Row could not be found.', 404);

    const formUrls = [
        ...formAttachmentUrls(row.form_data),
        ...row.tasks.flatMap(({ link }) => formAttachmentUrls(link?.form_data)),
    ];
    const taskFileUrls = row.tasks
        .flatMap((t) => (t.attachments as TaskAttachment[] | null) ?? [])
        .filter((a) => a.type !== 'location')
        .map((a) => a.url);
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
        redis.del(REMINDER_CHAINLIST_REVISION),
        invalidateTimeline(row.project_id),
        queueChainlistFileDeletions(row.project_id, 'forms', formUrls),
        queueChainlistFileDeletions(row.project_id, 'steps', taskFileUrls),
        taskIds.length > 0 ? redis.del(...taskIds.map((taskId) => WORKSPACE_TASK_KEY(taskId))) : Promise.resolve(),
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
    const blueprintRevision = await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY);
    const blueprintIds = await resolveVisibleBlueprintIds(projectId, blueprintId, isWrite, employeeId);
    if (blueprintIds.length === 0) return { blueprints: [] };

    const projectRevision = await getCacheRevision(TIMELINE_PROJECT_REVISION_KEY(projectId));
    const targetPage = blueprintId ? page : 1;
    const key = TIMELINE_LIST_KEY(
        projectId,
        blueprintId,
        order,
        [...blueprintIds].sort(),
        targetPage,
        blueprintRevision,
        projectRevision,
    );
    return cacheTimelineRows(key, targetPage, () => buildTimelineRows(projectId, blueprintIds, targetPage, order));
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

const timelineSearchFields = (
    row: RowRow,
    steps: ReadonlyMap<string, Awaited<ReturnType<typeof findTimelineSearchSteps>>[number]>,
    people: ReadonlyMap<string, string[]>,
) => [
    ...serialSearchFields(row.serial_number),
    row.project.name,
    row.project.blueprint.name,
    row.blueprint.name,
    ...formResponseSearchFields(row.form_data as FormDataEntry[] | null),
    ...chainlistTimestampSearchFields(row.created_at, TIMEZONE),
    ...row.tasks.flatMap((task) => {
        const step = steps.get(task.step_id);
        return [
            ...chainlistTimestampSearchFields(task.planned_at, TIMEZONE),
            ...chainlistTimestampSearchFields(task.completed_at, TIMEZONE),
            ...chainlistTimestampSearchFields(task.cancelled_at, TIMEZONE),
            ...formResponseSearchFields(task.link?.form_data as FormDataEntry[] | null),
            ...(task.link?.serial_number != null ? serialSearchFields(task.link.serial_number) : []),
            task.remarks,
            ...(step ? stepSummarySearchFields(step) : []),
            ...formLinkLabelSearchFields(step?.setting_form_submit),
            task.completed_at ? ['Yes', 'Completed'] : task.cancelled_at ? ['No', 'Cancelled'] : [],
            task.cancelled_at && !task.planned_at ? 'Skipped' : undefined,
            ...(task.doer_id ? [task.doer_id] : (step?.doer_ids ?? [])).flatMap((id) => people.get(id) ?? []),
        ];
    }),
];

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

    const blueprintRevision = await getCacheRevision(TIMELINE_BLUEPRINT_REVISION_KEY);
    const blueprintIds = await resolveVisibleBlueprintIds(projectId, blueprintId, isWrite, employeeId);
    if (blueprintIds.length === 0) return { blueprints: [] };

    const projectRevision = await getCacheRevision(TIMELINE_PROJECT_REVISION_KEY(projectId));
    const targetPage = blueprintId ? page : 1;
    const listKey = TIMELINE_LIST_KEY(
        projectId,
        blueprintId,
        order,
        [...blueprintIds].sort(),
        targetPage,
        blueprintRevision,
        projectRevision,
    );
    const peopleRevision = await getCacheRevision(WORKSPACE_DOER_SEARCH_REVISION_KEY);
    return cacheTimelineRows(TIMELINE_SEARCH_KEY(listKey, term, peopleRevision), targetPage, async () => {
        const matching = await searchProjectedRecords(
            `chainlists:timeline:${projectId}:${[...blueprintIds].sort().join(':')}`,
            [blueprintRevision, projectRevision, peopleRevision],
            term,
            async () => {
                const allRows = await findTimelineRowsByProject(projectId, blueprintIds);
                const tasks = allRows.flatMap((row) => row.tasks);
                const steps = await findTimelineSearchSteps([...new Set(tasks.map((task) => task.step_id))]);
                const byStep = new Map(steps.map((step) => [step.id, step]));
                const employeeIds = [
                    ...new Set([
                        ...tasks.flatMap((task) => (task.doer_id ? [task.doer_id] : [])),
                        ...steps.flatMap((step) => step.doer_ids),
                    ]),
                ];
                const employees = await findTimelineSearchEmployees(employeeIds);
                const people = new Map(
                    employees.map(({ id, name, designation, department }) => [id, [name, designation, department]]),
                );
                return allRows.map((row, newestIndex) => ({
                    record: { id: row.id, blueprint_id: row.blueprint_id, newestIndex },
                    fields: timelineSearchFields(row, byStep, people),
                }));
            },
        );
        const direction = order === 'OLDEST' ? -1 : 1;
        const rowsByBlueprint = new Map<string, typeof matching>(blueprintIds.map((id) => [id, []]));
        for (const row of matching) rowsByBlueprint.get(row.blueprint_id)?.push(row);
        const pages = blueprintIds.map((id) => ({
            blueprint_id: id,
            ...paginateRows(
                (rowsByBlueprint.get(id) ?? []).sort((a, b) => direction * (a.newestIndex - b.newestIndex)),
                targetPage,
                (row) => row.id,
            ),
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
        analyzeEmployeeIds.length > 0
            ? redis.del(...analyzeEmployeeIds.map(REMINDER_CHAINLIST_TASKS_REVISION))
            : Promise.resolve(),
        invalidateWorkspaceCaches(analyzeCandidates.map((t) => t.blueprint_id)),
    ]);

    return { row, newRows, updatedTasks };
};
