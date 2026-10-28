import type { DiscreditRow } from './discredits.model';

export const shapeDiscredit = (d: DiscreditRow) => ({
    id: d.id,
    employee_id: d.employee_id,
    note: d.note,
    points: d.points,
    created_at: d.created_at,
    updated_at: d.updated_at,
});
