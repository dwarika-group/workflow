import type { FormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';

export interface FormSubmissionPreview {
    confirm: (row: TaskRow) => void;
    remove: () => void;
}

export interface FormSubmitTarget {
    projectId: string;
    blueprintId: string;
    title?: string;
    initialData?: RowFormFieldInput[] | null;
    prefill?: FormPrefill;
}

export interface FormSubmitDialogProps extends FormSubmitTarget {
    isOpen: boolean;
    preparePreview?: (data: RowFormFieldInput[]) => FormSubmissionPreview | undefined;
    queueOnOffline?: boolean;
    onRestore: (data: RowFormFieldInput[]) => void;
    onCancel: () => void;
}

export interface FormSubmitFieldsProps {
    form: FormFieldConfig[];
    readOnly?: boolean;
    title: string;
    initialData?: RowFormFieldInput[] | null;
    prefill?: FormPrefill;
    onSave: (data: RowFormFieldInput[]) => void | Promise<void>;
    uploadFiles: (files: File[], type: 'photo' | 'document') => Promise<string[]>;
    onCancel: () => void;
}
