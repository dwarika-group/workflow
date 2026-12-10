import type { Frequency } from 'util/repeating.util';

export const BLUEPRINT_IDS_KEY = (employeeId: string, frequency: Frequency): string =>
    `checklists:blueprints:list:${employeeId}:${frequency}`;
export const BLUEPRINT_RULE_KEY = (id: string): string => `checklists:blueprints:${id}:with-doer`;

export const RECURRING_LIST_SELECT = {
    id: true,
    doer_id: true,
    name: true,
    remarks: true,
    priority: true,
    frequency: true,
    starts_at: true,
};
