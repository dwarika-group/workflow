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
