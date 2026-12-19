import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import FormSettingsDialog from './FormSettingsDialog';
import type { useProjectFormSettings } from './ProjectFormSettings.viewmodel';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';

export default function ProjectFormSettings({
    vm,
    canEdit,
    projects,
}: {
    vm: ReturnType<typeof useProjectFormSettings>;
    canEdit: boolean;
    projects: PipelineProjectData[];
}) {
    const { dialog, canWrite, entryOf, baselineOf, nextSerialNumberOf, save } = vm;

    return (
        <DialogInstances
            of={dialog}
            live={(instance) => ({
                entry: entryOf(instance),
                baseline: baselineOf(instance),
                nextSerialNumber: nextSerialNumberOf(instance),
            })}
        >
            {(instance, { isOpen, close, live: { entry, baseline, nextSerialNumber } }) => {
                return (
                    <DialogItemScope
                        present={projects.some(
                            (item) =>
                                item.id === instance.project.id &&
                                item.forms?.some((form) => form.blueprint_id === instance.blueprintId),
                        )}
                    >
                        <FormSettingsDialog
                            isOpen={isOpen && canWrite}
                            projectId={instance.project.id}
                            blueprintId={entry.blueprint_id}
                            form={entry.form}
                            nextSerialNumber={nextSerialNumber}
                            formSetting={instance.restored ?? baseline}
                            baseline={baseline}
                            forceEnable={instance.restored !== null}
                            canEdit={canEdit}
                            onSaveSettings={(setting) => save(setting, instance, close)}
                            onCancel={close}
                        />
                    </DialogItemScope>
                );
            }}
        </DialogInstances>
    );
}
