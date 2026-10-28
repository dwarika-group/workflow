import type { TaskRow } from './checklists.model';

export const shapeCreatedTask = (t: TaskRow) => ({
    id: t.id,
    name: t.name,
    priority: t.priority,
    planned_at: t.planned_at,
    assigner_id: t.assigner_id,
    doer_id: t.doer_id,
});
