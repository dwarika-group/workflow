import { toFormDataJson } from 'util/formRecord.util';
import { toTaskAttachments } from 'util/storage.util';
import { readStepSettings } from 'util/settings.util';
import type { WorkspaceTaskRow } from './workspace.model';

export const shapeWorkspaceTask = (t: WorkspaceTaskRow) => {
    const settings = readStepSettings(t.step.settings);
    return {
        id: t.id,
        step_id: t.step_id,
        step_name: t.step.name,
        planned_at: t.planned_at?.toISOString() ?? null,
        ...(t.completed_at && { completed_at: t.completed_at.toISOString() }),
        chosen_doer_id: t.doer_id ?? null,
        setting_choose_doer: settings.setting_choose_doer,
        duration: t.step.duration,
        setting_file_upload: settings.setting_file_upload,
        setting_remarks: settings.setting_remarks,
        setting_record_location: settings.setting_record_location,
        attachments: toTaskAttachments(t.attachments),
        remarks: t.remarks ?? null,
        row_id: t.row_id,
        serial_number: t.row.serial_number,
        form_data: toFormDataJson(t.row.records),
        row_created_at: t.row.created_at.toISOString(),
        project_id: t.project_id,
        project_name: t.project.name,
        blueprint_id: t.blueprint_id,
        blueprint_name: t.blueprint.name,
    };
};
