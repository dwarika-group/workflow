import type { TaskRow } from 'modules/checklists/checklists.model';

export const shapeUnplanned = (t: TaskRow) => ({
    id: t.id,
    name: t.name,
    ...(t.remarks ? { remarks: t.remarks } : {}),
    priority: t.priority,
    planned_at: t.planned_at,
    completed_at: t.completed_at,
    verified_at: t.verified_at,
    assigner_id: t.assigner_id,
    doer_id: t.doer_id,
});
