import type { FormFieldConfig } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface FormFieldDialogProps {
    isOpen: boolean;
    field: FormFieldConfig | null;
    existingLabels: string[];
    onSave: (patch: Partial<FormFieldConfig>) => void;
    onCancel: () => void;
}
