import type { TaskRow } from 'modules/checklists/checklists.model';
import type { RecurringRow } from './repeating.model';

export const shapeRepeatingTask = (t: TaskRow) => ({
    id: t.id,
    doer_id: t.doer_id,
    repeating_id: t.repeating_id,
    name: t.name,
    ...(t.remarks ? { remarks: t.remarks } : {}),
    priority: t.priority,
    planned_at: t.planned_at,
    completed_at: t.completed_at,
    verified_at: t.verified_at,
    frequency: t.repeating?.frequency ?? null,
});

export const shapeBlueprint = (r: RecurringRow) => ({
    id: r.id,
    doer_id: r.doer_id,
    name: r.name,
    ...(r.remarks ? { remarks: r.remarks } : {}),
    priority: r.priority,
    frequency: r.frequency,
});
