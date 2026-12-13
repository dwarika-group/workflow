import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';

export interface FormSettingDraft extends ChainlistFormSetting {
    setting_password_protect_form?: string | null;
}

export interface FormSettingsDialogProps {
    isOpen: boolean;
    canEdit: boolean;
    projectId: string;
    blueprintId: string;
    form: FormFieldConfig[];
    nextSerialNumber: number;
    formSetting: FormSettingDraft;
    forceEnable?: boolean;
    baseline?: ChainlistFormSetting;
    onSaveSettings: (formSetting: FormSettingDraft) => void;
    onCancel: () => void;
}
