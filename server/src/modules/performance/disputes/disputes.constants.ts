import { encodeSearchCacheTerm } from 'util/search.util';

export const DISPUTES_LIST_KEY = (employeeId: string, from: string, to: string, order: string): string =>
    `v1:performance:disputes:list:${employeeId}:${from}:${to}:${order}`;
export const DISPUTES_SEARCH_KEY = (
    employeeId: string,
    from: string,
    to: string,
    order: string,
    terms: readonly string[],
): string =>
    `v1:performance:disputes:search:${employeeId}:${from}:${to}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const DISPUTE_ITEM_KEY = (employeeId: string, id: string): string =>
    `v1:performance:disputes:item:${employeeId}:${id}`;
export const DISPUTES_EMPLOYEE_PATTERNS = (employeeId: string): string[] => [
    `v1:performance:disputes:item:${employeeId}:*`,
    `v1:performance:disputes:list:${employeeId}:*`,
    `v1:performance:disputes:search:${employeeId}:*`,
];
export const DISPUTES_ALL_PATTERN = 'v1:performance:disputes:*';

export const CHECKLIST_TASK_SELECT = {
    id: true,
    name: true,
    assigner_id: true,
    doer_id: true,
    repeating_id: true,
    planned_at: true,
};

export const CHAINLIST_TASK_SELECT = {
    id: true,
    planned_at: true,
    doer_id: true,
    step: { select: { name: true, position: true } },
    row: { select: { serial_number: true } },
    project: { select: { name: true } },
    blueprint: { select: { name: true } },
};

export const CHECKLIST_REPORT_TASK_SELECT = { ...CHECKLIST_TASK_SELECT, completed_at: true };

export const CHAINLIST_REPORT_TASK_SELECT = { ...CHAINLIST_TASK_SELECT, completed_at: true };
