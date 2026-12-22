import { failureMessage } from 'services/apiClient';
import { asOwnWrites, holdPendingChanges } from 'services/indexedDb';
import type { PendingChanges } from 'services/indexedDb';
import type { EnqueueOptions, ToastContextValue } from './ToastProvider.types';

export interface UndoableAction<T> extends Pick<EnqueueOptions, 'global' | 'replaceKey' | 'onLeave'> {
    message: string;
    failure: string;
    commit: () => Promise<T>;
    revert?: () => void;
    onSuccess?: (result: T) => void;
    settle?: () => void;
    reopen?: (error: unknown) => void;
    pending?: PendingChanges[];
}

const replacedHolds = new Map<string, () => void>();

const isTempId = (id: string) => id.startsWith('temp_');

const holdEach = (pending: PendingChanges[]) => {
    const releases = pending.map(holdPendingChanges);
    return () => releases.forEach((releaseHold) => releaseHold());
};

const holdAll = (pending: PendingChanges[] = [], replaceKey?: string) => {
    const releaseTemps = holdEach(pending.map((entry) => ({ ...entry, ids: entry.ids.filter(isTempId) })));
    const releaseSaved = holdEach(pending.map((entry) => ({ ...entry, ids: entry.ids.filter((id) => !isTempId(id)) })));
    const release = () => {
        releaseTemps();
        releaseSaved();
        if (replaceKey && replacedHolds.get(replaceKey) === release) replacedHolds.delete(replaceKey);
    };
    if (replaceKey) {
        replacedHolds.get(replaceKey)?.();
        if (pending.length) replacedHolds.set(replaceKey, release);
    }
    return { release, releaseTemps };
};

export function enqueueUndoable<T>(
    enqueue: ToastContextValue['enqueue'],
    {
        message,
        failure,
        commit,
        revert,
        onSuccess,
        settle,
        reopen,
        global,
        replaceKey,
        onLeave,
        pending,
    }: UndoableAction<T>,
): () => void {
    let error: unknown;
    const { release, releaseTemps } = holdAll(pending, replaceKey);
    const revertOwn = () => asOwnWrites(() => revert?.());
    return enqueue({
        message,
        undo: true,
        global,
        replaceKey,
        onLeave,
        onUndo: () => {
            release();
            try {
                revertOwn();
            } finally {
                settle?.();
            }
        },
        onCommit: () =>
            Promise.resolve()
                .then(() => {
                    releaseTemps();
                    return commit();
                })
                .then(
                    (result) => {
                        release();
                        asOwnWrites(() => onSuccess?.(result));
                    },
                    (cause: unknown) => {
                        error = cause;
                        release();
                        revertOwn();
                        enqueue({ message: failureMessage(cause, failure), immediate: true });
                        throw cause;
                    },
                )
                .finally(() => settle?.()),
        restore: reopen && (() => reopen(error)),
    });
}
