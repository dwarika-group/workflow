import { toZonedDateKey } from 'util/timezone.util';
import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems, refreshCachedItems } from 'util/cacheItems.util';
import { searchKeywords } from 'util/searchMatch';
import { findChecklistSearchIds, type ChecklistSearchKind } from './checklists.search';
import { getCachedBlueprints } from './repeating/repeating.cache';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import {
    CHECKLIST_LIST_KEY,
    CHECKLIST_LIST_ORDERS,
    CHECKLIST_SEARCH_KEY,
    CHECKLIST_SEARCH_PATTERN,
    CHECKLIST_EMPLOYEE_SEARCH_PATTERN,
    TASK_ITEM_KEY,
} from './checklists.constants';
import { findTasksByIds } from './checklists.model';
import type { TaskRow } from './checklists.model';
import type { TaskListResult } from './checklists.types';
import { shapeTask } from './checklists.view';

const asTask = (task: TaskRow) => task;

export const refreshTaskCache = async (id: string): Promise<TaskRow | null> =>
    (await refreshCachedItems(TASK_ITEM_KEY, [id], findTasksByIds, asTask))[0] ?? null;

const withBlueprintRemarks = async (tasks: TaskRow[]): Promise<TaskRow[]> => {
    const blueprintIds = [...new Set(tasks.flatMap((task) => (task.repeating_id ? [task.repeating_id] : [])))];
    const blueprints = new Map((await getCachedBlueprints(blueprintIds)).map((rule) => [rule.id, rule]));
    return tasks.map((task) =>
        task.repeating_id ? { ...task, remarks: blueprints.get(task.repeating_id)?.remarks ?? null } : task,
    );
};

export const refreshTaskRecord = async (id: string) => {
    const row = await refreshTaskCache(id);
    return row ? shapeTask((await withBlueprintRemarks([row]))[0]!) : null;
};

export type TaskRecord = NonNullable<Awaited<ReturnType<typeof refreshTaskRecord>>>;

export const invalidateChecklistTasks = (ids: readonly string[]): Promise<void> => dropCachedItems(TASK_ITEM_KEY, ids);

export const invalidateChecklistList = (kind: ChecklistSearchKind, employeeId: string): Promise<void> =>
    dropCached(CHECKLIST_LIST_ORDERS.map((order) => CHECKLIST_LIST_KEY(kind, employeeId, order)));

export const invalidateEmployeeChecklistSearch = (employeeId: string): Promise<void> =>
    dropCachedPattern(CHECKLIST_EMPLOYEE_SEARCH_PATTERN(employeeId));

export const invalidateChecklistSearches = (): Promise<void> => dropCachedPattern(CHECKLIST_SEARCH_PATTERN);

const fetchCachedTaskList = async <Shaped>(
    cacheKey: string,
    page: number,
    findIds: () => Promise<string[]>,
    shape: (t: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> => {
    const { items, pagination } = await cacheAsideList<TaskRow, TaskRow>({
        idsKey: cacheKey,
        itemKey: TASK_ITEM_KEY,
        page,
        rebuild: async () => ({ ids: await findIds() }),
        fetchMissing: findTasksByIds,
        shape: asTask,
    });
    return { tasks: (await withBlueprintRemarks(items)).map(shape), pagination };
};

export const fetchChecklistList = <Shaped>(
    kind: ChecklistSearchKind,
    employeeId: string,
    page: number,
    order: string,
    findIds: () => Promise<string[]>,
    shape: (task: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> =>
    fetchCachedTaskList(CHECKLIST_LIST_KEY(kind, employeeId, order), page, findIds, shape);

export const searchChecklistTasks = async <Shaped>(
    employeeId: string,
    kind: ChecklistSearchKind,
    q: string,
    page: number,
    order: string,
    shape: (t: TaskRow) => Shaped,
    taskId?: string,
): Promise<TaskListResult<Shaped>> => {
    const terms = searchKeywords(q);
    if (!terms.length) return { tasks: [], pagination: EMPTY_PAGE };

    const today = toZonedDateKey(new Date());
    return fetchCachedTaskList(
        CHECKLIST_SEARCH_KEY(kind, employeeId, order, today, taskId, terms),
        page,
        () => findChecklistSearchIds(employeeId, kind, terms, order, taskId, today),
        shape,
    );
};
