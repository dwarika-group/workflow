export const BLUEPRINT_LIST_REVISION_KEY = (employeeId: string): string =>
    `checklists:blueprints:list:revision:${employeeId}`;
export const BLUEPRINT_LIST_KEY = (employeeId: string, revision: string): string =>
    `checklists:blueprints:list:${employeeId}:by-frequency:${revision}`;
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
