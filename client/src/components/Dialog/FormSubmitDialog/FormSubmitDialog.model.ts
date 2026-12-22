import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { StagedFormFiles } from './FormSubmitDialog.types';
import type { ChainlistFile, RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import type { PendingChanges } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';

export function queueFormSubmission<T>(
    enqueue: ToastContextValue['enqueue'],
    items: RowFormFieldInput[],
    submission: {
        commit: () => Promise<T>;
        onSuccess?: (result: T) => void;
        rollback?: () => void;
        pending?: PendingChanges[];
    },
    restore: (items: RowFormFieldInput[]) => void,
) {
    enqueueUndoable(enqueue, {
        message: 'Form will be submitted',
        failure: 'Failed to submit form',
        commit: submission.commit,
        onSuccess: submission.onSuccess,
        revert: submission.rollback,
        reopen: () => restore(items),
        pending: submission.pending,
    });
}

export async function uploadStagedFormFiles(
    form: FormFieldConfig[],
    items: RowFormFieldInput[],
    files: StagedFormFiles,
    upload: (files: File[], type: 'photo' | 'document') => Promise<ChainlistFile[] | null>,
): Promise<RowFormFieldInput[] | null> {
    if (!files.size) return items;
    const fields = new Map(form.map((field) => [field.label, field.type]));
    const uploadedItems = await Promise.all(
        items.map(async (item) => {
            const type = fields.get(item.label);
            if (!Array.isArray(item.data) || (type !== 'photos' && type !== 'documents')) return item;
            const urls = item.data.filter((value): value is string => typeof value === 'string' && files.has(value));
            if (!urls.length) return item;
            const uploaded = await upload(
                urls.map((url) => files.get(url)!),
                type === 'documents' ? 'document' : 'photo',
            );
            if (!uploaded) return null;
            if (uploaded.length !== urls.length) throw new Error('Files could not be uploaded.');
            const byUrl = new Map(urls.map((url, index) => [url, uploaded[index]!]));
            return {
                ...item,
                data: item.data.map((value) => (typeof value === 'string' ? (byUrl.get(value) ?? value) : value)),
            };
        }),
    );
    return uploadedItems.every((item) => item !== null) ? uploadedItems : null;
}
