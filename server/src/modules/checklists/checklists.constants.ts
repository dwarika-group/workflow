import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';

export const UNPLANNED_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:unplanned:${employeeId}:revision`;
export const DELEGATED_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:delegated:${employeeId}:revision`;
export const REPEATING_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:repeating:${employeeId}:revision`;

export const TASK_CACHE_KEY = (taskId: string, revision: string | null) =>
    `checklists:tasks:v9:${taskId}:${revision ?? 'initial'}`;
export const TASK_REVISION_KEY = (taskId: string) => `checklists:tasks:v9:revision:${taskId}`;

export const CHECKLIST_PEOPLE_SEARCH_REVISION = 'checklists:search-people:revision';
export const SEARCH_IDS_KEY = (
    employeeId: string,
    type: string,
    term: readonly string[],
    order: string,
    revision: string,
    taskId?: string,
): string =>
    `checklists:search:${employeeId}:${SEARCH_CACHE_VERSION}:${type}:${order}:${revision}:${taskId ?? 'all'}:${encodeSearchCacheTerm(JSON.stringify(term))}`;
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
