import type { FormFieldSchema, FormFieldType } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface FormDesignerDialogProps {
    isOpen: boolean;
    initialSchema: FormFieldSchema[];
    requiresDuration: boolean;
    requiresSerial: boolean;
    reservedLabels?: string[];
    onSave: (schema: FormFieldSchema[]) => void;
    onCancel: () => void;
}

export type AppendableFieldType = Extract<FormFieldType, 'text' | 'number' | 'options' | 'photos' | 'documents'>;
