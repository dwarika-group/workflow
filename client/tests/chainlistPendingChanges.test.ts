import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readStoredList, updateStoredList } from 'services/indexedDb';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { enqueueStepEdit } from 'features/chainlists/shared/utility/undoStepEdit';
import { queueFormSubmission } from 'components/Dialog/FormSubmitDialog/FormSubmitDialog.model';

type Task = { id: string; remarks: string | null };
type Row = { id: string; serial: number };

const collect = () => {
    const toasts: EnqueueOptions[] = [];
    const enqueue = (options: EnqueueOptions) => {
        toasts.push(options);
        return () => {};
    };
    return { toasts, enqueue };
};

describe('chainlist pending undo changes', () => {
    it('keeps edited remarks through a workspace refetch and saves the server value after commit', async () => {
        const owner = 'chainlist-remarks';
        const store = 'ListChainlistWorkspace';
        await updateStoredList<Task>(owner, store, () => [{ id: 'task', remarks: null }]);
        const { toasts, enqueue } = collect();
        let applied: Promise<void> | undefined;
        const patch = (remarks: string | null) =>
            updateStoredList<Task>(owner, store, (tasks) => tasks.map((task) => ({ ...task, remarks })));
        const done = enqueueStepEdit(
            enqueue,
            owner,
            'task',
            'Remarks will be updated',
            async () => () => {
                applied = patch('Saved');
            },
            'Failed to save remarks',
            undefined,
            () => void patch('Draft'),
            undefined,
            undefined,
            [{ employeeId: owner, store, ids: ['task'] }],
        );
        await updateStoredList<Task>(owner, store, () => [{ id: 'task', remarks: null }]);
        expect(await readStoredList<Task>(owner, store)).toEqual([{ id: 'task', remarks: 'Draft' }]);
        await toasts[0]!.onCommit!();
        await done;
        await applied;
        expect(await readStoredList<Task>(owner, store)).toEqual([{ id: 'task', remarks: 'Saved' }]);
    });

    it('keeps a temp timeline row through a refetch and swaps it for the created row', async () => {
        const owner = 'chainlist-form';
        const store = 'ListChainlistTimeline';
        await updateStoredList<Row>(owner, store, () => [{ id: 'row-1', serial: 1 }]);
        void updateStoredList<Row>(owner, store, (rows) => [...rows, { id: 'temp_row_1', serial: 2 }]);
        const { toasts, enqueue } = collect();
        let confirmed: Promise<void> | undefined;
        queueFormSubmission(
            enqueue,
            [],
            {
                commit: async () => ({ id: 'row-2', serial: 2 }),
                onSuccess: (row) => {
                    confirmed = updateStoredList<Row>(owner, store, (rows) => [
                        ...rows.filter(({ id }) => id !== 'temp_row_1'),
                        row,
                    ]);
                },
                pending: [{ employeeId: owner, store, ids: ['temp_row_1'] }],
            },
            () => {},
        );
        await updateStoredList<Row>(owner, store, () => [{ id: 'row-1', serial: 1 }]);
        expect(await readStoredList<Row>(owner, store)).toEqual([
            { id: 'row-1', serial: 1 },
            { id: 'temp_row_1', serial: 2 },
        ]);
        await toasts[0]!.onCommit!();
        await confirmed;
        expect(await readStoredList<Row>(owner, store)).toEqual([
            { id: 'row-1', serial: 1 },
            { id: 'row-2', serial: 2 },
        ]);
    });
});
