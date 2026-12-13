import type { Prisma } from '@prisma/client';
import { readProjectFlags, type publicFormSettings } from 'util/settings.util';
import type { ProjectRow } from './projects.model';

const shapeProjectDoerIds = (p: ProjectRow) => {
    const doerIds = new Set<string>();
    for (const step of p.blueprint.steps) {
        for (const { doer_id } of step.doers) doerIds.add(doer_id);
    }
    return [...doerIds];
};

export interface ProjectFormEntry {
    blueprint_id: string;
    name: string;
    form: Prisma.JsonValue;
    start_number: number | null;
    setting: ReturnType<typeof publicFormSettings> | null;
}

export const shapeProject = (p: ProjectRow, forms: ProjectFormEntry[] = []) => {
    const rootFlags = readProjectFlags(p.form_settings.filter((f) => f.blueprint_id === p.blueprint_id));
    return {
        id: p.id,
        name: p.name,
        blueprint: { id: p.blueprint.id, name: p.blueprint.name },
        start_number: p.start_number,
        forms,
        doer_ids: shapeProjectDoerIds(p),
        doer_mode: p.doer_mode,
        doer_list: p.doer_list.map((w) => w.doer_id),
        setting_internal_form_enabled: rootFlags.setting_internal_form_enabled,
        setting_external_form_enabled: rootFlags.setting_external_form_enabled,
        created_at: p.created_at,
        updated_at: p.updated_at,
    };
};
