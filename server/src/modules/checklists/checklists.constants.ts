import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';

export const UNPLANNED_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:unplanned:${employeeId}:revision`;
export const DELEGATED_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:delegated:${employeeId}:revision`;
export const REPEATING_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:repeating:${employeeId}:revision`;

export const TASK_CACHE_KEY = (assignerId: string, doerId: string, taskId: string): string =>
    `checklists:tasks:v8:${assignerId}:${doerId}:${taskId}`;
export const TASK_REF_KEY = (taskId: string): string => `checklists:tasks:v8:ref:${taskId}`;
export const TASK_BY_ASSIGNER_PATTERN = (assignerId: string): string => `checklists:tasks:v8:${assignerId}:*`;
export const TASK_BY_DOER_PATTERN = (doerId: string): string => `checklists:tasks:v8:*:${doerId}:*`;

export const CHECKLIST_PEOPLE_SEARCH_REVISION = 'checklists:search-people:revision';
export const SEARCH_IDS_KEY = (
    employeeId: string,
    type: string,
    term: readonly string[],
    order: string,
    revision: string,
    taskId?: string,
): string =>
    `checklists:search:${employeeId}:v7:${type}:${order}:${revision}:${taskId ?? 'all'}:${encodeSearchCacheTerm(JSON.stringify(term))}`;
export const CHECKLIST_TASK_SEARCH_REVISION = (employeeId: string) => `checklists:search:${employeeId}:revision`;

export const SEARCH_TASK_SELECT = {
    id: true,
    repeating_id: true,
    assigner_id: true,
    doer_id: true,
    name: true,
    remarks: true,
    priority: true,
    planned_at: true,
    completed_at: true,
    verified_at: true,
    repeating: { select: { frequency: true } },
};

export { PAGE_SIZE, REDIS_TTL };
