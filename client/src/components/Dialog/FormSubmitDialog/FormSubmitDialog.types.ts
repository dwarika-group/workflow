import type { DialogItemBinding } from '../itemBinding';
import type { FormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import type { PendingChanges } from 'services/indexedDb';

export interface FormSubmissionPreview {
    confirm: (row: TaskRow) => void;
    remove: () => void;
    pending: PendingChanges[];
}

export type StagedFormFiles = ReadonlyMap<string, File>;

export interface FormSubmitTarget {
    itemBinding?: DialogItemBinding;
    projectId: string;
    blueprintId: string;
    title?: string;
    initialData?: RowFormFieldInput[] | null;
    initialFiles?: StagedFormFiles;
    prefill?: FormPrefill;
    queueOnOffline?: boolean;
}

export interface FormSubmitDialogProps extends FormSubmitTarget {
    isOpen: boolean;
    preparePreview?: (data: RowFormFieldInput[]) => FormSubmissionPreview | undefined;
    onRestore: (data: RowFormFieldInput[], files: StagedFormFiles) => void;
    onCancel: () => void;
}

export interface FormSubmitFieldsProps {
    form: FormFieldConfig[];
    readOnly?: boolean;
    title: string;
    initialData?: RowFormFieldInput[] | null;
    initialFiles?: StagedFormFiles;
    prefill?: FormPrefill;
    onSave: (data: RowFormFieldInput[], files: StagedFormFiles) => void;
    onCancel: () => void;
}
