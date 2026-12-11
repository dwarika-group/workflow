import type { FormFieldConfig, FormFieldType } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface FormDesignerDialogProps {
    isOpen: boolean;
    forceEnable?: boolean;
    initialForm: FormFieldConfig[];
    requiresDuration: boolean;
    requiresSerial: boolean;
    reservedLabels?: string[];
    onSave: (form: FormFieldConfig[]) => void;
    onCancel: () => void;
}

export type AppendableFieldType = Extract<
    FormFieldType,
    'text' | 'number' | 'options' | 'photos' | 'documents' | 'location'
>;
