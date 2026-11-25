import type { RepeatingRow } from './repeating.model';

export const shapeRepeating = (a: RepeatingRow) => ({
    id: a.id,
    blueprint: a.blueprint,
    project: a.project,
    name: a.name,
    frequency: a.frequency,
    starts_at: a.starts_at,
    created_at: a.created_at,
});
