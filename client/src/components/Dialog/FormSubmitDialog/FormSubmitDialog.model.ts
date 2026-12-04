import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { failureMessage } from 'services/apiClient';

export function queueFormSubmission(
    enqueue: ToastContextValue['enqueue'],
    items: RowFormFieldInput[],
    submission: { commit: () => Promise<unknown>; rollback?: () => void },
    restore: (items: RowFormFieldInput[]) => void,
) {
    enqueue({
        message: 'Form will be submitted',
        undo: true,
        onUndo: submission.rollback,
        onCommit: async () => {
            try {
                await submission.commit();
                enqueue({ message: 'Form submitted.', immediate: true });
            } catch (error) {
                submission.rollback?.();
                enqueue({ message: failureMessage(error, 'Failed to submit form'), immediate: true });
                throw error;
            }
        },
        restore: () => restore(items),
    });
}
