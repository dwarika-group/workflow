import { describe, expect, it, vi } from 'vitest';
import { queueFormSubmission, uploadStagedFormFiles } from 'components/Dialog/FormSubmitDialog/FormSubmitDialog.model';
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
        expect(enqueue).toHaveBeenCalledOnce();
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

it('uploads a staged attachment only on commit and substitutes the stored file', async () => {
    const enqueue = vi.fn((_options: EnqueueOptions) => () => {});
    const attachment = new File(['pdf'], 'receipt.pdf');
    const stored = { type: 'document' as const, name: `${'1'.repeat(26)}.pdf` };
    const uploaded = { type: 'document' as const, name: `${'2'.repeat(26)}.pdf` };
    const values = [{ label: 'Attachments', data: ['blob:receipt', stored] }];
    const files = new Map([['blob:receipt', attachment]]);
    const submit = vi.fn();
    const upload = vi.fn(async () => [uploaded]);
    const restore = vi.fn();
    const fields = [{ type: 'documents' as const, label: 'Attachments' }];
    queueFormSubmission(
        enqueue,
        values,
        {
            commit: async () => submit(await uploadStagedFormFiles(fields, values, files, upload)),
        },
        restore,
    );
    expect(upload).not.toHaveBeenCalled();
    const action = enqueue.mock.calls[0]![0];
    action.onUndo?.();
    action.restore?.();
    expect(restore).toHaveBeenCalledWith(values);
    expect(upload).not.toHaveBeenCalled();
    await action.onCommit?.();
    expect(upload).toHaveBeenCalledWith([attachment], 'document');
    expect(submit).toHaveBeenCalledWith([
        {
            label: 'Attachments',
            data: [uploaded, stored],
        },
    ]);
});
