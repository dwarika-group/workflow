import { failureMessage } from 'services/apiClient';
import type { EnqueueOptions, ToastContextValue } from './ToastProvider.types';

export interface UndoableAction<T> extends Pick<EnqueueOptions, 'global' | 'replaceKey' | 'onLeave'> {
    message: string;
    failure: string;
    commit: () => Promise<T>;
    revert?: () => void;
    onSuccess?: (result: T) => void;
    settle?: () => void;
    reopen?: (error: unknown) => void;
}

export function enqueueUndoable<T>(
    enqueue: ToastContextValue['enqueue'],
    { message, failure, commit, revert, onSuccess, settle, reopen, global, replaceKey, onLeave }: UndoableAction<T>,
): () => void {
    let error: unknown;
    return enqueue({
        message,
        undo: true,
        global,
        replaceKey,
        onLeave,
        onUndo: () => {
            try {
                revert?.();
            } finally {
                settle?.();
            }
        },
        onCommit: () =>
            Promise.resolve()
                .then(commit)
                .then(
                    (result) => onSuccess?.(result),
                    (cause: unknown) => {
                        error = cause;
                        revert?.();
                        enqueue({ message: failureMessage(cause, failure), immediate: true });
                        throw cause;
                    },
                )
                .finally(() => settle?.()),
        restore: reopen && (() => reopen(error)),
    });
}
