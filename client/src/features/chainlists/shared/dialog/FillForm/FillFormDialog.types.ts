import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';

export interface FillFormDialogProps {
    isOpen: boolean;
    projectId: string;
    blueprintId: string;
    form: FormFieldConfig[];
    initialData?: RowFormFieldInput[] | null;
    onSave: (data: RowFormFieldInput[]) => void;
    onCancel: () => void;
}
