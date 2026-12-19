import { describe, it, expect, vi } from 'vitest';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';

const toasts = () => {
    const queued: EnqueueOptions[] = [];
    const enqueue = (options: EnqueueOptions) => {
        queued.push(options);
        return () => {};
    };
    return { queued, enqueue };
};

const action = (commit: () => Promise<string>) => {
    const calls: string[] = [];
    const reopen = vi.fn();
    return {
        calls,
        reopen,
        options: {
            message: 'Thing will be saved',
            failure: 'Failed to save thing',
            commit,
            onSuccess: (result: string) => calls.push(`success:${result}`),
            revert: () => calls.push('revert'),
            settle: () => calls.push('settle'),
            reopen,
        },
    };
};

describe('enqueueUndoable', () => {
    it('queues one undo toast with the message', () => {
        const { queued, enqueue } = toasts();
        enqueueUndoable(enqueue, action(() => Promise.resolve('ok')).options);
        expect(queued).toHaveLength(1);
        expect(queued[0]).toMatchObject({ message: 'Thing will be saved', undo: true });
    });

    it('puts the data back and cleans up on undo, then reopens without an error', () => {
        const { queued, enqueue } = toasts();
        const { calls, reopen, options } = action(() => Promise.resolve('ok'));
        enqueueUndoable(enqueue, options);
        queued[0]!.onUndo!();
        queued[0]!.restore!();
        expect(calls).toEqual(['revert', 'settle']);
        expect(reopen).toHaveBeenCalledWith(undefined);
    });

    it('applies the result and cleans up when the commit succeeds', async () => {
        const { queued, enqueue } = toasts();
        const { calls, options } = action(() => Promise.resolve('ok'));
        enqueueUndoable(enqueue, options);
        await queued[0]!.onCommit!();
        expect(calls).toEqual(['success:ok', 'settle']);
        expect(queued).toHaveLength(1);
    });

    it('puts the data back, explains, rethrows and reopens with the error when the commit fails', async () => {
        const { queued, enqueue } = toasts();
        const error = new Error('Refused.');
        const { calls, reopen, options } = action(() => Promise.reject(error));
        enqueueUndoable(enqueue, options);
        await expect(queued[0]!.onCommit!()).rejects.toBe(error);
        expect(calls).toEqual(['revert', 'settle']);
        expect(queued[1]).toMatchObject({ message: 'Refused.', immediate: true });
        queued[0]!.restore!();
        expect(reopen).toHaveBeenCalledWith(error);
    });

    it('treats a commit that throws synchronously as a failure', async () => {
        const { queued, enqueue } = toasts();
        const { calls, options } = action(() => {
            throw new Error('Broken.');
        });
        enqueueUndoable(enqueue, options);
        await expect(queued[0]!.onCommit!()).rejects.toThrow('Broken.');
        expect(calls).toEqual(['revert', 'settle']);
    });
});
