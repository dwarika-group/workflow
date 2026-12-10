import { createHash } from 'node:crypto';
import { REMINDER_CALENDAR_REVISION } from './reminder.constants';
import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, scanKeys, singleFlight, getCacheRevision } from 'config/cache.config';
import { paginate } from 'util/search.util';
import { checklistSearchKeywords } from 'util/checklistSearch';
import { findChecklistSearchIds, type ChecklistSearchKind } from './checklists.search';
import { getCachedBlueprints } from './repeating/repeating.cache';
import { EMPTY_PAGE } from 'util/list.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    TASK_CACHE_KEY,
    TASK_REF_KEY,
    TASK_BY_ASSIGNER_PATTERN,
    TASK_BY_DOER_PATTERN,
    CHECKLIST_TASK_SEARCH_REVISION,
    CHECKLIST_PEOPLE_SEARCH_REVISION,
    SEARCH_IDS_KEY,
} from './checklists.constants';
import { findTaskById, findTasksByIds } from './checklists.model';
import type { TaskRow } from './checklists.model';
import type { TaskListResult } from './checklists.types';

export const cacheTask = (t: TaskRow) =>
    Promise.all([
        redisRecord.set(TASK_CACHE_KEY(t.assigner_id, t.doer_id, t.id), t, jitter(REDIS_TTL)),
        redis.set(TASK_REF_KEY(t.id), `${t.assigner_id}:${t.doer_id}`, 'EX', jitter(REDIS_TTL)),
    ]);

export const refreshTaskCache = async (id: string): Promise<TaskRow | null> => {
    const task = await findTaskById(id);
    if (task) await cacheTask(task);
    return task;
};

export const getPageTasks = async (pageIds: string[]): Promise<(TaskRow | null)[]> => {
    if (pageIds.length === 0) return [];

    const refVals = await redis.mget(...pageIds.map((id) => TASK_REF_KEY(id)));

    const validPairs = pageIds
        .map((id, i) => {
            const ref = refVals[i];
            if (!ref) return null;
            const [a, d] = ref.split(':') as [string, string];
            return { idx: i, id, key: TASK_CACHE_KEY(a, d, id) };
        })
        .filter((p): p is { idx: number; id: string; key: string } => p !== null);

    const taskVals = validPairs.length > 0 ? await redisRecord.mget(...validPairs.map((p) => p.key)) : [];

    const hitMap = new Map<string, TaskRow>();
    validPairs.forEach((p, j) => {
        const val = taskVals[j];
        if (val) hitMap.set(p.id, JSON.parse(val) as TaskRow);
    });

    const missIds = pageIds.filter((id) => !hitMap.has(id));
    const missMap = new Map<string, TaskRow>();
    if (missIds.length > 0) {
        const rows = await findTasksByIds(missIds);
        await Promise.all(rows.map((t) => cacheTask(t)));
        for (const t of rows) missMap.set(t.id, t);
    }

    const tasks = pageIds.map((id) => hitMap.get(id) ?? missMap.get(id) ?? null);
    const blueprintIds = [...new Set(tasks.flatMap((task) => (task?.repeating_id ? [task.repeating_id] : [])))];
    const blueprints = new Map((await getCachedBlueprints(blueprintIds)).map((rule) => [rule.id, rule]));
    return tasks.map((task) =>
        task?.repeating_id ? { ...task, remarks: blueprints.get(task.repeating_id)?.remarks ?? null } : task,
    );
};

export const dropTaskCache = (assignerId: string, doerId: string, taskId: string) =>
    Promise.all([redis.del(TASK_CACHE_KEY(assignerId, doerId, taskId)), redis.del(TASK_REF_KEY(taskId))]);

export const dropEmployeeCache = async (employeeId: string): Promise<void> => {
    const [, assignerKeys, doerKeys] = await Promise.all([
        redis.del(CHECKLIST_TASK_SEARCH_REVISION(employeeId)),
        scanKeys(TASK_BY_ASSIGNER_PATTERN(employeeId)),
        scanKeys(TASK_BY_DOER_PATTERN(employeeId)),
    ]);
    const taskKeys = [...new Set([...assignerKeys, ...doerKeys])];
    const refKeys = taskKeys.map((k) => TASK_REF_KEY(k.split(':').pop()!));
    const all = [...taskKeys, ...refKeys];
    if (all.length > 0) await redis.del(...all);
};

export const fetchCachedBackfill = async (
    employeeId: string,
    day: string,
    items: unknown,
    build: () => Promise<string[][]>,
): Promise<string[][]> => {
    const [calendarRevision, taskRevision] = await Promise.all([
        getCacheRevision(REMINDER_CALENDAR_REVISION),
        getCacheRevision(CHECKLIST_TASK_SEARCH_REVISION(employeeId)),
    ]);
    const digest = createHash('sha256').update(JSON.stringify(items)).digest('hex');
    const key = `checklists:backfill:${employeeId}:${day}:${calendarRevision}:${taskRevision}:${digest}`;
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as string[][];

    return singleFlight(key, async () => {
        const schedules = await build();
        await redisRecord.set(key, schedules, jitter(REDIS_TTL));
        return schedules;
    });
};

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
    const idsKey = SEARCH_IDS_KEY(employeeId, kind, terms, order, peopleRevision + ':' + taskRevision, taskId);
    return fetchCachedTaskList(
        idsKey,
        page,
        () => findChecklistSearchIds(employeeId, kind, terms, order, taskId),
        shape,
    );
};
