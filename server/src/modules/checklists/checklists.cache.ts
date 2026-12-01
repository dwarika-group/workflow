import { redisRecord } from 'config/redisRecord.config';
import type { Prisma } from '@prisma/client';
import { redis, jitter, scanKeys, singleFlight, getCacheRevision } from 'config/cache.config';
import { paginate, searchKeywords } from 'util/search.util';
import { EMPTY_PAGE } from 'util/list.util';
import {
    REDIS_TTL,
    PAGE_SIZE,
    TASK_CACHE_KEY,
    TASK_REF_KEY,
    TASK_BY_ASSIGNER_PATTERN,
    TASK_BY_DOER_PATTERN,
    SEARCH_EMPLOYEE_PATTERN,
    SEARCH_IDS_KEY,
} from './checklists.constants';
import { findTasksByIds, findTasksByWhere, matchesTaskTerm } from './checklists.model';
import type { TaskRow } from './checklists.model';
import type { TaskListResult } from './checklists.types';

export const cacheTask = (t: TaskRow) =>
    Promise.all([
        redisRecord.set(TASK_CACHE_KEY(t.assigner_id, t.doer_id, t.id), t, jitter(REDIS_TTL)),
        redis.set(TASK_REF_KEY(t.id), `${t.assigner_id}:${t.doer_id}`, 'EX', jitter(REDIS_TTL)),
    ]);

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

    return pageIds.map((id) => hitMap.get(id) ?? missMap.get(id) ?? null);
};

export const dropTaskCache = (assignerId: string, doerId: string, taskId: string) =>
    Promise.all([redis.del(TASK_CACHE_KEY(assignerId, doerId, taskId)), redis.del(TASK_REF_KEY(taskId))]);

export const dropEmployeeCache = async (employeeId: string): Promise<void> => {
    const [searchKeys, assignerKeys, doerKeys] = await Promise.all([
        scanKeys(SEARCH_EMPLOYEE_PATTERN(employeeId)),
        scanKeys(TASK_BY_ASSIGNER_PATTERN(employeeId)),
        scanKeys(TASK_BY_DOER_PATTERN(employeeId)),
    ]);
    const taskKeys = [...new Set([...assignerKeys, ...doerKeys])];
    const refKeys = taskKeys.map((k) => TASK_REF_KEY(k.split(':').pop()!));
    const all = [...searchKeys, ...taskKeys, ...refKeys];
    if (all.length > 0) await redis.del(...all);
};

const shapePage = <Shaped>(rawTasks: (TaskRow | null)[], shape: (t: TaskRow) => Shaped): Shaped[] =>
    rawTasks.map((t) => (t ? shape(t) : null)).filter((t): t is Shaped => t !== null);

export const fetchCachedTaskList = async <Shaped>(
    cacheKey: string,
    page: number,
    findAll: () => Promise<TaskRow[]>,
    shape: (t: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> => {
    let ids: string[];
    const cachedIds = await redisRecord.get(cacheKey);

    if (cachedIds) {
        ids = JSON.parse(cachedIds) as string[];
    } else {
        ids = await singleFlight(cacheKey, async () => {
            const all = await findAll();
            const idsArr = all.map((t) => t.id);
            await Promise.all([redisRecord.set(cacheKey, idsArr, jitter(REDIS_TTL)), ...all.map(cacheTask)]);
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
    year: number | undefined,
    findAll: () => Promise<TaskRow[]>,
    shape: (task: TaskRow) => Shaped,
): Promise<TaskListResult<Shaped>> => {
    const revision = await getCacheRevision(revisionKey);
    return fetchCachedTaskList(`${revisionKey}:${revision}:${order}:${year ?? 'all'}`, page, findAll, shape);
};

export const searchChecklistTasks = <Shaped>(
    employeeId: string,
    kind: string,
    where: Prisma.ChecklistTaskWhereInput,
    q: string,
    page: number,
    order: string,
    year: number | null,
    shape: (t: TaskRow) => Shaped,
    taskId?: string,
): Promise<TaskListResult<Shaped>> => {
    const term = searchKeywords(q);
    if (!term.length) return Promise.resolve({ tasks: [], pagination: EMPTY_PAGE });

    if (taskId) {
        return findTasksByWhere({ ...where, id: taskId }, order).then((rows) => ({
            tasks: rows.filter((row) => matchesTaskTerm(row, term)).map(shape),
            pagination: EMPTY_PAGE,
        }));
    }
    const idsKey = SEARCH_IDS_KEY(employeeId, kind, term.join(' '), order, year);
    const findMatching = async () => {
        const all = await findTasksByWhere(where, order);
        return all.filter((t) => matchesTaskTerm(t, term));
    };
    return fetchCachedTaskList(idsKey, page, findMatching, shape);
};
