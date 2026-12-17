import { toFormLinks, toFormulaData } from 'util/stepRecord.util';
import { isIndependentFormStep, readStepSettings } from 'util/settings.util';
import type { StepRow, BlueprintRow } from './blueprints.model';

export const shapeStep = (s: StepRow) => {
    const settings = readStepSettings(s.settings);
    return {
        id: s.id,
        position: s.position,
        name: s.name,
        color: s.color,
        type: s.type,
        duration: s.duration,
        setting_async_mode: settings.setting_async_mode,
        setting_inherit_time: settings.setting_inherit_time,
        setting_examine_timetable: settings.setting_examine_timetable,
        setting_notify_doers: settings.setting_notify_doers,
        setting_choose_doer: settings.setting_choose_doer,
        setting_remarks: settings.setting_remarks,
        setting_form_submit: settings.setting_form_submit,
        form_links: toFormLinks(s.records),
        setting_file_upload: settings.setting_file_upload,
        setting_record_location: settings.setting_record_location,
        setting_additional_duration: settings.setting_additional_duration,
        setting_utility_mode: settings.setting_utility_mode,
        setting_independent_form: settings.setting_independent_form,
        setting_forward_uploads: settings.setting_forward_uploads,
        setting_computed_columns: settings.setting_computed_columns,
        formula_data: toFormulaData(s.records),
        setting_yes_action: settings.setting_yes_action,
        setting_yes_jump_step_id: settings.setting_yes_jump_step_id,
        setting_no_action: settings.setting_no_action,
        setting_no_jump_step_id: settings.setting_no_jump_step_id,
        setting_skip_action: settings.setting_skip_action,
        setting_skip_jump_step_id: settings.setting_skip_jump_step_id,
        link_blueprint: s.link_blueprint,
        doer_ids: (s.doers ?? []).map((d) => d.doer_id),
        created_at: s.created_at,
        updated_at: s.updated_at,
    };
};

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
