import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { EMPLOYEE_SELECT } from 'util/user.util';

export const UNPLANNED_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:unplanned:${employeeId}:revision`;
export const DELEGATED_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:delegated:${employeeId}:revision`;
export const REPEATING_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:list:repeating:${employeeId}:revision`;

export const TASK_CACHE_KEY = (assignerId: string, doerId: string, taskId: string): string =>
    `checklists:tasks:v6:${assignerId}:${doerId}:${taskId}`;
export const TASK_REF_KEY = (taskId: string): string => `checklists:tasks:ref:${taskId}`;
export const TASK_BY_ASSIGNER_PATTERN = (assignerId: string): string => `checklists:tasks:v6:${assignerId}:*`;
export const TASK_BY_DOER_PATTERN = (doerId: string): string => `checklists:tasks:v6:*:${doerId}:*`;

export const SEARCH_IDS_KEY = (
    employeeId: string,
    type: string,
    term: string,
    order: string,
    year: number | null,
): string => `checklists:search:${employeeId}:${type}:${order}:${year ?? 'all'}:${encodeSearchCacheTerm(term)}`;
export const SEARCH_EMPLOYEE_PATTERN = (employeeId: string): string => `checklists:search:${employeeId}:*`;

export const SEARCH_TASK_SELECT = {
    id: true,
    repeating_id: true,
    assigner_id: true,
    assigner: { select: EMPLOYEE_SELECT },
    doer_id: true,
    doer: { select: EMPLOYEE_SELECT },
    name: true,
    priority: true,
    planned_at: true,
    completed_at: true,
    verified_at: true,
    repeating: { select: { frequency: true } },
};

export { PAGE_SIZE, REDIS_TTL };
