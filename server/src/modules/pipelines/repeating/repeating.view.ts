import type { RepeatingRow } from './repeating.model';

export const shapeRepeating = (a: RepeatingRow) => ({
    id: a.id,
    blueprint: { id: a.blueprint.id, name: a.blueprint.name },
    doer_ids: [...new Set(a.blueprint.steps.flatMap(({ doers }) => doers.map(({ doer_id }) => doer_id)))],
    project: a.project,
    name: a.name,
    frequency: a.frequency,
    starts_at: a.starts_at,
    created_at: a.created_at,
});
