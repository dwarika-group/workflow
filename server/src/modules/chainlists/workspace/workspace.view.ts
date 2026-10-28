import { readStepSettings } from 'util/settings.util';
import type { WorkspaceTaskRow } from './workspace.model';

export const shapeWorkspaceTask = (t: WorkspaceTaskRow) => {
    const settings = readStepSettings(t.step.settings);
    return {
        id: t.id,
        step_id: t.step_id,
        step_name: t.step.name,
        planned_at: t.planned_at,
        duration: t.step.duration,
        setting_file_upload: settings.setting_file_upload,
        setting_remarks: settings.setting_remarks,
        setting_record_location: settings.setting_record_location,
        attachments: t.attachments ?? [],
        remarks: t.remarks ?? null,
        row_id: t.row_id,
        serial_number: t.row.serial_number,
        form_data: t.row.form_data ?? [],
        row_created_at: t.row.created_at,
        project_id: t.project_id,
        project_name: t.project.name,
        blueprint_id: t.blueprint_id,
        blueprint_name: t.blueprint.name,
    };
};

export const shapeBroadcastWorkspaceTask = (t: WorkspaceTaskRow, chosenDoerId: string | null) => ({
    ...shapeWorkspaceTask(t),
    chosen_doer_id: chosenDoerId,
});
