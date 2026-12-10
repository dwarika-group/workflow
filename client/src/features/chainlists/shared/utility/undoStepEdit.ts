import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { failureMessage } from 'services/apiClient';

export const enqueueStepEdit = (
    enqueue: ToastContextValue['enqueue'],
    message: string,
    commit: () => Promise<void>,
    fallback: string,
    restore?: () => void,
) =>
    new Promise<void>((resolve) => {
        enqueue({
            message,
            undo: true,
            onUndo: () => {
                try {
                    restore?.();
                } finally {
                    resolve();
                }
            },
            onCommit: async () => {
                try {
                    await commit();
                } catch (error) {
                    restore?.();
                    enqueue({ message: failureMessage(error, fallback), immediate: true });
                } finally {
                    resolve();
                }
            },
        });
    });
