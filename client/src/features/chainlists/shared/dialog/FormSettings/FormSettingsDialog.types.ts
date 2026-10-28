import type { FormFieldSchema } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';

export interface FormSettingsDialogProps {
    isOpen: boolean;
    canEdit: boolean;
    projectId: string;
    blueprintId: string;
    schema: FormFieldSchema[];
    formSetting: ChainlistFormSetting;
    forceEnable?: boolean;
    onSaveSettings: (formSetting: ChainlistFormSetting) => void;
    onCancel: () => void;
}
