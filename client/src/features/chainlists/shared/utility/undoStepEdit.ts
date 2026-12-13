import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { beginChainlistAction } from './pendingPipelineChanges';
import { failureMessage } from 'services/apiClient';

export const enqueueStepEdit = (
    enqueue: ToastContextValue['enqueue'],
    ownerId: string | null | undefined,
    taskId: string,
    message: string,
    commit: () => Promise<void>,
    fallback: string,
    restore?: () => void,
    preview?: () => void,
) => {
    const release = beginChainlistAction(ownerId, taskId);
    if (!release) return Promise.resolve();
    preview?.();
    return new Promise<void>((resolve) => {
        enqueue({
            message,
            undo: true,
            onUndo: () => {
                try {
                    restore?.();
                } finally {
                    release();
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
                    release();
                    resolve();
                }
            },
        });
    });
};
