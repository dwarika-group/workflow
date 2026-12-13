import { randomUUID } from 'node:crypto';
import { toZonedDateKey } from 'util/timezone.util';
import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, singleFlight, getCacheRevision } from 'config/cache.config';
import { paginate } from 'util/search.util';
import { checklistSearchKeywords } from 'util/checklistSearch';
import { findChecklistSearchIds, type ChecklistSearchKind } from './checklists.search';
import { getCachedBlueprints } from './repeating/repeating.cache';
import { EMPTY_PAGE } from 'util/list.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    TASK_CACHE_KEY,
    TASK_REVISION_KEY,
    CHECKLIST_TASK_SEARCH_REVISION,
    CHECKLIST_PEOPLE_SEARCH_REVISION,
    SEARCH_IDS_KEY,
} from './checklists.constants';
import { findTaskById, findTasksByIds } from './checklists.model';
import type { TaskRow } from './checklists.model';
import type { TaskListResult } from './checklists.types';

const cacheTask = (task: TaskRow, revision: string | null) =>
    redisRecord.set(TASK_CACHE_KEY(task.id, revision), task, jitter(REDIS_TTL));

export const refreshTaskCache = async (id: string): Promise<TaskRow | null> => {
    const revision = await redis.get(TASK_REVISION_KEY(id));
    const task = await findTaskById(id);
    if (task) await cacheTask(task, revision);
    return task;
};

export const getPageTasks = async (pageIds: string[]): Promise<(TaskRow | null)[]> => {
    if (pageIds.length === 0) return [];

    const revisions = await redis.mget(...pageIds.map(TASK_REVISION_KEY));
    const revisionById = new Map(pageIds.map((id, index) => [id, revisions[index]!]));
    const cached = await redisRecord.mget(...pageIds.map((id) => TASK_CACHE_KEY(id, revisionById.get(id) ?? null)));
    const tasksById = new Map<string, TaskRow>();
    cached.forEach((value, index) => {
        if (value) tasksById.set(pageIds[index]!, JSON.parse(value) as TaskRow);
    });

    const missingIds = pageIds.filter((id) => !tasksById.has(id));
    if (missingIds.length) {
        const rows = await findTasksByIds(missingIds);
        await Promise.all(rows.map((row) => cacheTask(row, revisionById.get(row.id) ?? null)));
        for (const row of rows) tasksById.set(row.id, row);
    }

    const tasks = pageIds.map((id) => tasksById.get(id) ?? null);
    const blueprintIds = [...new Set(tasks.flatMap((task) => (task?.repeating_id ? [task.repeating_id] : [])))];
    const blueprints = new Map((await getCachedBlueprints(blueprintIds)).map((rule) => [rule.id, rule]));
    return tasks.map((task) =>
        task?.repeating_id ? { ...task, remarks: blueprints.get(task.repeating_id)?.remarks ?? null } : task,
    );
};

export async function invalidateChecklistTasks(ids: readonly string[]): Promise<void> {
    if (!ids.length) return;
    const revision = randomUUID();
    const pipeline = redis.pipeline();
    // The revision must outlive the entity cache so an expired revision cannot reveal an older value.
    for (const id of ids) pipeline.set(TASK_REVISION_KEY(id), revision, 'EX', REDIS_TTL + 120);
    const results = await pipeline.exec();
    const failure = results?.find(([error]) => error)?.[0];
    if (failure) throw failure;
}

export const invalidateEmployeeChecklistSearch = (employeeId: string) =>
    redis.del(CHECKLIST_TASK_SEARCH_REVISION(employeeId));

const shapePage = <Shaped>(rawTasks: (TaskRow | null)[], shape: (t: TaskRow) => Shaped): Shaped[] =>
    rawTasks.map((t) => (t ? shape(t) : null)).filter((t): t is Shaped => t !== null);

const fetchCachedTaskList = async <Shaped>(
    cacheKey: string,
    page: number,
    findIds: () => Promise<string[]>,
    shape: (t: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> => {
    let ids: string[];
    const cachedIds = await redisRecord.get(cacheKey);

    if (cachedIds) {
        ids = JSON.parse(cachedIds) as string[];
    } else {
        ids = await singleFlight(cacheKey, async () => {
            const idsArr = await findIds();
            await redisRecord.set(cacheKey, idsArr, jitter(REDIS_TTL));
            return idsArr;
        });
    }

    const { pageIds, safePage, total_pages } = paginate(ids, page, PAGE_SIZE);
    const tasks = shapePage(await getPageTasks(pageIds), shape);

    return { tasks, pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages } };
};

export const fetchFilteredTaskList = async <Shaped>(
    revisionKey: string,
    page: number,
    order: string,
    findIds: () => Promise<string[]>,
    shape: (task: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> => {
    const revision = await getCacheRevision(revisionKey);
    return fetchCachedTaskList(`${revisionKey}:${revision}:${order}`, page, findIds, shape);
};

export const searchChecklistTasks = async <Shaped>(
    employeeId: string,
    kind: ChecklistSearchKind,
    q: string,
    page: number,
    order: string,
    shape: (t: TaskRow) => Shaped,
    taskId?: string,
): Promise<TaskListResult<Shaped>> => {
    const terms = checklistSearchKeywords(q);
    if (!terms.length) return { tasks: [], pagination: EMPTY_PAGE };

    const [peopleRevision, taskRevision] = await Promise.all([
        getCacheRevision(CHECKLIST_PEOPLE_SEARCH_REVISION),
        getCacheRevision(CHECKLIST_TASK_SEARCH_REVISION(employeeId)),
    ]);
    const today = toZonedDateKey(new Date());
    const idsKey = SEARCH_IDS_KEY(employeeId, kind, terms, order, `${peopleRevision}:${taskRevision}:${today}`, taskId);
    return fetchCachedTaskList(
        idsKey,
        page,
        () => findChecklistSearchIds(employeeId, kind, terms, order, taskId, today),
        shape,
    );
};
