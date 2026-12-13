import { readProjectFlags } from 'util/settings.util';
import type { ProjectRow } from 'modules/pipelines/projects/projects.model';

export const shapeFormCard = (project: ProjectRow, blueprint: { id: string; name: string }, doerIds: string[]) => ({
    id: `${project.id}:${blueprint.id}`,
    project_id: project.id,
    name: project.name,
    blueprint: { id: blueprint.id, name: blueprint.name },
    doer_ids: doerIds,
    created_at: project.created_at,
    updated_at: project.updated_at,
    setting_internal_form_enabled: readProjectFlags(
        project.form_settings.filter(({ blueprint_id }) => blueprint_id === blueprint.id),
    ).setting_internal_form_enabled,
});
