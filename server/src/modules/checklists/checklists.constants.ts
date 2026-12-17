import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import type { ChecklistSearchKind } from './checklists.search';

export const CHECKLIST_LIST_ORDERS = ['NEWEST', 'OLDEST'] as const;

export const CHECKLIST_LIST_KEY = (kind: ChecklistSearchKind, employeeId: string, order: string): string =>
    `v1:checklists:${kind}:list:${employeeId}:${order}`;

export const CHECKLIST_SEARCH_KEY = (
    kind: ChecklistSearchKind,
    employeeId: string,
    order: string,
    today: string,
    taskId: string | undefined,
    terms: readonly string[],
): string =>
    `v1:checklists:${kind}:search:${employeeId}:${order}:${today}:${taskId ?? 'all'}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;

export const CHECKLIST_EMPLOYEE_SEARCH_PATTERN = (employeeId: string): string =>
    `v1:checklists:*:search:${employeeId}:*`;
export const CHECKLIST_SEARCH_PATTERN = 'v1:checklists:*:search:*';

export const TASK_ITEM_KEY = (taskId: string): string => `v1:checklists:tasks:item:${taskId}`;

export const CHECKLIST_PEOPLE_SEARCH_REVISION = 'checklists:search-people:revision';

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
