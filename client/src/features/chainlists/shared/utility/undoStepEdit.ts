import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import type { PendingChanges } from 'services/indexedDb';
import { beginChainlistAction } from './pendingPipelineChanges';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';

interface PendingEdit {
    release: () => void;
    resolve: () => void;
    origin: unknown;
}

const pendingEdits = new Map<string, PendingEdit>();

export const enqueueStepEdit = <Origin = undefined>(
    enqueue: ToastContextValue['enqueue'],
    ownerId: string | null | undefined,
    taskId: string,
    message: string,
    commit: (origin: Origin) => Promise<void | (() => void)>,
    fallback: string,
    restore?: (origin: Origin) => void,
    preview?: () => void,
    reopen?: (origin: Origin) => void,
    replace?: { key: string; origin: Origin },
    pending?: PendingChanges[],
) => {
    const replaceKey = replace && `${ownerId ?? ''}:${replace.key}`;
    const previous = replaceKey ? pendingEdits.get(replaceKey) : undefined;
    const release = previous ? previous.release : beginChainlistAction(ownerId, taskId);
    if (!release) return Promise.resolve();
    const origin = (previous ? previous.origin : replace?.origin) as Origin;
    previous?.resolve();
    preview?.();
    return new Promise<void>((resolve) => {
        const entry: PendingEdit = { release, resolve, origin };
        if (replaceKey) pendingEdits.set(replaceKey, entry);
        const leave = () => {
            if (replaceKey && pendingEdits.get(replaceKey) === entry) pendingEdits.delete(replaceKey);
        };
        const finish = () => {
            leave();
            release();
            resolve();
        };
        enqueueUndoable(enqueue, {
            message,
            failure: fallback,
            replaceKey,
            onLeave: leave,
            commit: () => commit(origin),
            onSuccess: (apply) => {
                if (apply) apply();
            },
            revert: restore && (() => restore(origin)),
            settle: finish,
            reopen: reopen && (() => reopen(origin)),
            pending,
        });
    });
};
