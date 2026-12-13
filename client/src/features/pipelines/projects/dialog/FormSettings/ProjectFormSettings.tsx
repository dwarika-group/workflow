import FormSettingsDialog from './FormSettingsDialog';
import type { useProjectFormSettings } from './ProjectFormSettings.viewmodel';

export default function ProjectFormSettings({
    vm,
    canEdit,
}: {
    vm: ReturnType<typeof useProjectFormSettings>;
    canEdit: boolean;
}) {
    const { projectId, open, entry, restored, baseline, nextSerialNumber, close, save } = vm;
    if (!projectId || !entry) return null;

    return (
        <FormSettingsDialog
            key={`${projectId}:${entry.blueprint_id}`}
            isOpen={open}
            projectId={projectId}
            blueprintId={entry.blueprint_id}
            form={entry.form}
            nextSerialNumber={nextSerialNumber}
            formSetting={restored ?? baseline}
            baseline={baseline}
            forceEnable={restored !== null}
            canEdit={canEdit}
            onSaveSettings={save}
            onCancel={close}
        />
    );
}
