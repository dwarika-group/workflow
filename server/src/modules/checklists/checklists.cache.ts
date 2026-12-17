import { toZonedDateKey } from 'util/timezone.util';
import { redisRecord } from 'config/redisRecord.config';
import { jitter } from 'config/cache.config';
import { dropCached, dropCachedPattern, readCached, settleCached, trackCached } from 'util/cacheBuild.util';
import { paginate } from 'util/search.util';
import { searchKeywords } from 'util/searchMatch';
import { findChecklistSearchIds, type ChecklistSearchKind } from './checklists.search';
import { findBlueprintsByIds } from './repeating/repeating.model';
import { EMPTY_PAGE } from 'util/list.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    CHECKLIST_LIST_KEY,
    CHECKLIST_LIST_ORDERS,
    CHECKLIST_SEARCH_KEY,
    CHECKLIST_SEARCH_PATTERN,
    CHECKLIST_EMPLOYEE_SEARCH_PATTERN,
    TASK_ITEM_KEY,
} from './checklists.constants';
import { findTaskById, findTasksByIds } from './checklists.model';
import type { TaskRow } from './checklists.model';
import type { TaskListResult } from './checklists.types';

const cacheTask = (task: TaskRow) => redisRecord.set(TASK_ITEM_KEY(task.id), task, jitter(REDIS_TTL));

export const refreshTaskCache = async (id: string): Promise<TaskRow | null> => {
    await settleCached([TASK_ITEM_KEY(id)]);
    const task = await findTaskById(id);
    if (task) await cacheTask(task);
    return task;
};

const loadMissingTasks = async (ids: string[]): Promise<TaskRow[]> => {
    const rows = await findTasksByIds(ids);
    await Promise.all(rows.map(cacheTask));
    return rows;
};

export const getPageTasks = async (pageIds: string[]): Promise<(TaskRow | null)[]> => {
    if (pageIds.length === 0) return [];

    const cached = await redisRecord.mget(...pageIds.map(TASK_ITEM_KEY));
    const tasksById = new Map<string, TaskRow>();
    cached.forEach((value, index) => {
        if (value) tasksById.set(pageIds[index]!, JSON.parse(value) as TaskRow);
    });

    const missingIds = pageIds.filter((id) => !tasksById.has(id));
    if (missingIds.length) {
        const load = loadMissingTasks(missingIds);
        trackCached(missingIds.map(TASK_ITEM_KEY), load);
        for (const row of await load) tasksById.set(row.id, row);
    }

    const tasks = pageIds.map((id) => tasksById.get(id) ?? null);
    const blueprintIds = [...new Set(tasks.flatMap((task) => (task?.repeating_id ? [task.repeating_id] : [])))];
    const blueprints = new Map(
        (blueprintIds.length ? await findBlueprintsByIds(blueprintIds) : []).map((rule) => [rule.id, rule]),
    );
    return tasks.map((task) =>
        task?.repeating_id ? { ...task, remarks: blueprints.get(task.repeating_id)?.remarks ?? null } : task,
    );
};

export const invalidateChecklistTasks = (ids: readonly string[]): Promise<void> => dropCached(ids.map(TASK_ITEM_KEY));

export const invalidateChecklistList = (kind: ChecklistSearchKind, employeeId: string): Promise<void> =>
    dropCached(CHECKLIST_LIST_ORDERS.map((order) => CHECKLIST_LIST_KEY(kind, employeeId, order)));

export const invalidateEmployeeChecklistSearch = (employeeId: string): Promise<void> =>
    dropCachedPattern(CHECKLIST_EMPLOYEE_SEARCH_PATTERN(employeeId));

export const invalidateChecklistSearches = (): Promise<void> => dropCachedPattern(CHECKLIST_SEARCH_PATTERN);

const shapePage = <Shaped>(rawTasks: (TaskRow | null)[], shape: (t: TaskRow) => Shaped): Shaped[] =>
    rawTasks.map((t) => (t ? shape(t) : null)).filter((t): t is Shaped => t !== null);

const fetchCachedTaskList = async <Shaped>(
    cacheKey: string,
    page: number,
    findIds: () => Promise<string[]>,
    shape: (t: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> => {
    const ids = await readCached(cacheKey, findIds);
    const { pageIds, safePage, total_pages } = paginate(ids, page, PAGE_SIZE);
    const tasks = shapePage(await getPageTasks(pageIds), shape);

    return { tasks, pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages } };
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
