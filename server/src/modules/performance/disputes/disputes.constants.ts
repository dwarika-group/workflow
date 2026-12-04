import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';

export const DISPUTES_KEY = (employeeId: string, from: string, to: string): string =>
    `performance:disputes:${employeeId}:v5:${from}:${to}`;
export const DISPUTES_EMPLOYEE_PATTERN = (employeeId: string): string => `performance:disputes:${employeeId}:*`;

export { REDIS_TTL, PAGE_SIZE };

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
    step: { select: { name: true, position: true } },
    row: { select: { serial_number: true } },
    project: { select: { name: true } },
    blueprint: { select: { name: true } },
};

export const CHECKLIST_REPORT_TASK_SELECT = { ...CHECKLIST_TASK_SELECT, completed_at: true };

export const CHAINLIST_REPORT_TASK_SELECT = { ...CHAINLIST_TASK_SELECT, completed_at: true };
