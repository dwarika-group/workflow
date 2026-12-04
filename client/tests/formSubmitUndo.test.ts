import { describe, expect, it, vi } from 'vitest';
import { queueFormSubmission } from 'components/Dialog/FormSubmitDialog/FormSubmitDialog.model';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';

const draft = [
    { label: 'Feedback', data: 'Review the delivery schedule' },
    { label: 'Attachments', data: ['https://files.example.test/receipt.pdf'] },
];

function stageDraft() {
    const enqueue = vi.fn((_options: EnqueueOptions) => () => {});
    const submit = vi.fn(async (_draft: typeof draft) => undefined);
    const rollback = vi.fn();
    const restore = vi.fn();
    queueFormSubmission(enqueue, draft, { commit: () => submit(draft), rollback }, restore);
    return { enqueue, submit, rollback, restore, action: enqueue.mock.calls[0]![0] };
}

describe('in-app form submission undo', () => {
    it('restores answers and attachments without submitting on Undo', () => {
        const { action, rollback, restore, submit } = stageDraft();
        expect(action).toMatchObject({ message: 'Form will be submitted', undo: true });
        action.onUndo?.();
        action.restore?.();
        expect(rollback).toHaveBeenCalledOnce();
        expect(restore).toHaveBeenCalledExactlyOnceWith(draft);
        expect(submit).not.toHaveBeenCalled();
    });

    it('waits to submit until the toast commits', async () => {
        const { action, enqueue, restore, submit } = stageDraft();
        expect(submit).not.toHaveBeenCalled();
        await action.onCommit?.();
        expect(submit).toHaveBeenCalledExactlyOnceWith(draft);
        expect(enqueue).toHaveBeenLastCalledWith({ message: 'Form submitted.', immediate: true });
        expect(restore).not.toHaveBeenCalled();
    });

    it('rejects a failed submission so the toast provider can reopen the draft', async () => {
        const { action, enqueue, rollback, submit } = stageDraft();
        const error = new Error('Form is not accepting responses.');
        submit.mockRejectedValueOnce(error);
        await expect(action.onCommit?.()).rejects.toBe(error);
        expect(rollback).toHaveBeenCalledOnce();
        expect(enqueue).toHaveBeenLastCalledWith({ message: error.message, immediate: true });
    });
});
