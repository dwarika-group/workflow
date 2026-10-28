import type { FormFieldSchema } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface SchemaFieldDialogProps {
    isOpen: boolean;
    field: FormFieldSchema | null;
    existingLabels: string[];
    onSave: (patch: Partial<FormFieldSchema>) => void;
    onCancel: () => void;
}
