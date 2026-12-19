import { describe, expect, it, vi } from 'vitest';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { enqueueStepEdit } from 'features/chainlists/shared/utility/undoStepEdit';
import { beginChainlistAction } from 'features/chainlists/shared/utility/pendingPipelineChanges';

type Origin = { remarks: string | null; expected: string | null };

const setup = () => {
    const toasts: EnqueueOptions[] = [];
    const enqueue = vi.fn((options: EnqueueOptions) => {
        toasts.push(options);
        return () => {};
    });
    const commit = vi.fn(async (_origin: Origin) => {});
    const restore = vi.fn((_origin: Origin) => {});
    const edit = (taskId: string, remarks: string | null) =>
        enqueueStepEdit<Origin>(
            enqueue,
            'owner',
            taskId,
            'Remarks will be updated',
            commit,
            'Failed',
            restore,
            undefined,
            undefined,
            {
                key: `remarks:${taskId}`,
                origin: { remarks, expected: remarks },
            },
        );
    return { toasts, commit, restore, edit };
};

describe('replaceable step edits', () => {
    it('keeps the step lock and the first original value across replacing toasts', async () => {
        const { toasts, commit, restore, edit } = setup();
        const first = edit('task-a', 'original');
        const second = edit('task-a', 'first edit');
        await first;

        expect(toasts.map((toast) => toast.replaceKey)).toEqual(['owner:remarks:task-a', 'owner:remarks:task-a']);
        expect(beginChainlistAction('owner', 'task-a')).toBeNull();

        await toasts[1]!.onCommit!();
        await second;
        expect(commit).toHaveBeenCalledWith({ remarks: 'original', expected: 'original' });
        expect(restore).not.toHaveBeenCalled();

        const release = beginChainlistAction('owner', 'task-a');
        expect(release).not.toBeNull();
        release!();
    });

    it('undoes a replacing toast back to the first original value', async () => {
        const { toasts, restore, edit } = setup();
        void edit('task-b', 'original');
        const second = edit('task-b', 'first edit');
        toasts[1]!.onUndo!();
        await second;
        expect(restore).toHaveBeenCalledWith({ remarks: 'original', expected: 'original' });
    });

    it('starts a new chain once the earlier toast is leaving', async () => {
        const { toasts, commit, edit } = setup();
        const first = edit('task-c', 'original');
        toasts[0]!.onLeave!();
        const committing = toasts[0]!.onCommit!();
        await committing;
        await first;
        const second = edit('task-c', 'saved');
        await toasts[1]!.onCommit!();
        await second;
        expect(commit.mock.calls.map(([origin]) => origin.remarks)).toEqual(['original', 'saved']);
    });
});
