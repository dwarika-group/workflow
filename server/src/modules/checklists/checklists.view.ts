import type { TaskRow } from './checklists.model';

export const shapeCreatedTask = (t: TaskRow) => ({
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

export const shapeTask = (t: TaskRow) => ({
    ...shapeCreatedTask(t),
    ...(t.repeating_id ? { repeating_id: t.repeating_id, frequency: t.repeating?.frequency ?? null } : {}),
});
