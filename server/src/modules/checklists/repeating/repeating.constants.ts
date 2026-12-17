export const BLUEPRINT_LIST_KEY = (employeeId: string): string =>
    `v1:checklists:repeating:blueprint-list:${employeeId}`;

export const RECURRING_LIST_SELECT = {
    id: true,
    doer_id: true,
    name: true,
    remarks: true,
    priority: true,
    frequency: true,
    starts_at: true,
};
