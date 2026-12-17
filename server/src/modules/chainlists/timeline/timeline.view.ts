import { toFormDataJson } from 'util/formRecord.util';
import type { Prisma } from '@prisma/client';
import { toTaskAttachments } from 'util/storage.util';
import type { BlueprintRow, ProjectRow, TaskRow, RowRow } from './timeline.model';

import { shapeStep } from 'modules/pipelines/blueprints/blueprints.view';
import { isIndependentFormStep, readProjectFlags, shapeFormSettings } from 'util/settings.util';

export { shapeFormSettings };

export const shapeBlueprint = (b: BlueprintRow) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    form: b.form,
    created_at: b.created_at,
    updated_at: b.updated_at,
    steps: (b.steps ?? []).map(shapeStep),
    has_projects: (b._count?.projects ?? 0) > 0,
    parents: (b.linked_by_steps ?? []).map((s) => s.blueprint),
    setting_independent_form: (b.linked_by_steps ?? []).some(isIndependentFormStep),
});

export const shapeProject = (p: ProjectRow) => {
    const rootFlags = readProjectFlags(p.form_settings.filter((f) => f.blueprint_id === p.blueprint.id));
    return {
        id: p.id,
        name: p.name,
        blueprint: { id: p.blueprint.id, name: p.blueprint.name },
        start_number: p.start_number,
        doer_mode: p.doer_mode,
        doer_list: p.doer_list.map(({ doer_id }) => doer_id),
        setting_internal_form_enabled: rootFlags.setting_internal_form_enabled,
        setting_external_form_enabled: rootFlags.setting_external_form_enabled,
        form_settings: shapeFormSettings(p.form_settings),
        created_at: p.created_at,
        updated_at: p.updated_at,
    };
};

export const shapeTask = (t: TaskRow) => ({
    id: t.id,
    step_id: t.step_id,
    blueprint_id: t.blueprint_id,
    planned_at: t.planned_at,
    resolution: t.completed_at ? 'COMPLETED' : t.cancelled_at ? 'CANCELLED' : null,
    resolved_at: t.completed_at ?? t.cancelled_at ?? null,
    attachments: toTaskAttachments(t.attachments),
    remarks: t.remarks ?? null,
    chosen_doer_id: t.doer_id ?? null,
    linked_row_id: t.linked_row?.id ?? null,
    link_serial_number: t.link?.serial_number ?? null,
    link_form_data: t.link ? toFormDataJson(t.link.records) : null,
});

export const shapeRow = (r: RowRow) => ({
    id: r.id,
    serial_number: r.serial_number,
    form_data: toFormDataJson(r.records),
    created_at: r.created_at,
    points: (r.tasks ?? []).map(shapeTask),
});
