import { useAuthContext } from 'providers/AuthProvider';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useIdSet } from 'hooks/useIdSet';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import {
    DEFAULT_FORM_SETTING,
    getFormSettingsDialogValue,
    getFormSettingForceEnable,
    isSameFormSetting,
} from './TimelineView.model';
import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import type { ChainlistFormSetting, ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { failureMessage } from 'services/apiClient';

export function useTimelineFormSettings({
    selectedProjectId,
    selectedProject,
    selectedBlueprintId,
    setProjects,
    enqueue,
}: {
    selectedProjectId: string | null;
    selectedProject: ChainlistProjectData | null;
    selectedBlueprintId: string | null;
    setProjects: Dispatch<SetStateAction<ChainlistProjectData[]>>;
    enqueue: (opts: EnqueueOptions) => () => void;
}) {
    const { user } = useAuthContext();
    const [formSubmitDialogOpen, setFormSubmitDialogOpen] = useState(false);
    const [formSubmitInitialData, setFormSubmitInitialData] = useState<RowFormFieldInput[] | null>(null);
    const [formSettingsDialogOpen, setFormSettingsDialogOpen] = useState(false);
    const [formSettingsDialogBlueprintId, setFormSettingsDialogBlueprintId] = useState<string | null>(null);
    const pendingFormSetting = useIdSet();
    const [formSettingRestoreValues, setFormSettingRestoreValues] = useState<Record<string, ChainlistFormSetting>>({});

    const openFormSubmitDialog = () => {
        setFormSubmitInitialData(null);
        setFormSubmitDialogOpen(true);
    };
    const closeFormSubmitDialog = () => setFormSubmitDialogOpen(false);

    const openFormSettingsDialog = () => {
        if (!selectedBlueprintId) return;
        setFormSettingsDialogBlueprintId(selectedBlueprintId);
        setFormSettingRestoreValues((prev) => {
            if (!(selectedBlueprintId in prev)) return prev;
            const next = { ...prev };
            delete next[selectedBlueprintId];
            return next;
        });
        setFormSettingsDialogOpen(true);
    };
    const closeFormSettingsDialog = () => setFormSettingsDialogOpen(false);

    const formSettingsDialogValue = getFormSettingsDialogValue(
        formSettingsDialogBlueprintId,
        formSettingRestoreValues,
        selectedProject?.form_settings,
    );
    const formSettingForceEnable = getFormSettingForceEnable(formSettingsDialogBlueprintId, formSettingRestoreValues);

    const updateFormSetting = (formSetting: ChainlistFormSetting) => {
        const blueprintId = formSettingsDialogBlueprintId ?? selectedBlueprintId;
        if (!selectedProjectId || !selectedProject || !blueprintId) return;
        const projectId = selectedProjectId;
        const previous = selectedProject.form_settings[blueprintId] ?? DEFAULT_FORM_SETTING;
        setFormSettingsDialogOpen(false);
        if (isSameFormSetting(previous, formSetting)) return;

        const password = formSetting.setting_password_protect_form;
        const settingsUpdate = {
            ...formSetting,
            setting_password_protect_form: password === previous.setting_password_protect_form ? undefined : password,
            serial_number_limit:
                (formSetting.serial_number_limit ?? null) === (previous.serial_number_limit ?? null)
                    ? undefined
                    : (formSetting.serial_number_limit ?? null),
            response_deadline:
                (formSetting.response_deadline ?? null) === (previous.response_deadline ?? null)
                    ? undefined
                    : (formSetting.response_deadline ?? null),
        };
        const clearPreview = pipelinePreviewStore.stage(user?.id, {
            kind: 'formSetting',
            id: projectId,
            blueprintId,
            setting: formSetting,
        });

        const clearPendingFormSetting = () => {
            clearPreview();
            pendingFormSetting.remove(blueprintId);
        };
        const clearFormSettingRestoreValue = () =>
            setFormSettingRestoreValues((prev) => {
                if (!(blueprintId in prev)) return prev;
                const next = { ...prev };
                delete next[blueprintId];
                return next;
            });

        pendingFormSetting.add(blueprintId);
        enqueue({
            message: 'Form will be updated',
            undo: true,
            onCommit: () =>
                ChainlistService.updateProjectFormSetting(projectId, settingsUpdate, blueprintId).then(
                    (project) => {
                        setProjects((prev) => prev.map((p) => (p.id === projectId ? project : p)));
                        clearPendingFormSetting();
                        clearFormSettingRestoreValue();
                    },
                    (err) => {
                        clearPendingFormSetting();
                        enqueue({
                            message: failureMessage(err, 'Failed to update form setting'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => clearPendingFormSetting(),
            restore: () => {
                setFormSettingRestoreValues((prev) => ({ ...prev, [blueprintId]: formSetting }));
                setFormSettingsDialogBlueprintId(blueprintId);
                setFormSettingsDialogOpen(true);
            },
        });
    };

    return {
        formSubmitDialogOpen,
        setFormSubmitDialogOpen,
        formSubmitInitialData,
        setFormSubmitInitialData,
        openFormSubmitDialog,
        closeFormSubmitDialog,
        formSettingsDialogOpen,
        formSettingsDialogBlueprintId,
        pendingFormSettingBlueprintIds: pendingFormSetting.ids,
        openFormSettingsDialog,
        closeFormSettingsDialog,
        formSettingsDialogValue,
        formSettingForceEnable,
        updateFormSetting,
    };
}
