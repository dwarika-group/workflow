import type { FormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';

export interface FormSubmitDialogProps {
    isOpen: boolean;
    projectId: string;
    blueprintId: string;
    title?: string;
    initialData?: RowFormFieldInput[] | null;
    prefill?: FormPrefill;
    onSave?: (data: RowFormFieldInput[], password: string | null) => void | Promise<void>;
    onCancel: () => void;
}

export interface FormSubmitFieldsProps {
    form: FormFieldConfig[];
    title: string;
    initialData?: RowFormFieldInput[] | null;
    prefill?: FormPrefill;
    onSave: (data: RowFormFieldInput[]) => void | Promise<void>;
    uploadFiles: (files: File[], type: 'photo' | 'document') => Promise<string[]>;
    onCancel: () => void;
}
