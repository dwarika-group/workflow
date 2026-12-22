import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
    applyPendingChanges,
    getAllRecords,
    holdPendingChanges,
    readStoredList,
    releaseAllPendingChanges,
    updateStoredList,
    withPendingChanges,
} from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';

const store = 'ListPerformanceDiscredits';
type Item = { id: string; text: string };

const serverList = (items: Item[]) => () => items;

describe('pending undo changes', () => {
    it('keeps a removed item hidden when the server list is written back', async () => {
        const owner = 'pending-removed';
        await updateStoredList<Item>(
            owner,
            store,
            serverList([
                { id: 'a', text: 'A' },
                { id: 'b', text: 'B' },
            ]),
        );
        await updateStoredList<Item>(owner, store, (items) => items.filter(({ id }) => id !== 'b'));
        const release = holdPendingChanges({ employeeId: owner, store, ids: ['b'] });
        await updateStoredList<Item>(
            owner,
            store,
            serverList([
                { id: 'a', text: 'A' },
                { id: 'b', text: 'B' },
            ]),
        );
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'a', text: 'A' }]);
        expect(await getAllRecords<Item>(owner, store)).toEqual([{ id: 'a', text: 'A' }]);
        release();
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'a', text: 'A' }]);
    });

    it('keeps an edited item and a new temp item when the server list is written back', async () => {
        const owner = 'pending-kept';
        await updateStoredList<Item>(owner, store, serverList([{ id: 'a', text: 'Old' }]));
        await updateStoredList<Item>(owner, store, () => [
            { id: 'a', text: 'New' },
            { id: 'temp_discredit_1', text: 'Temp' },
        ]);
        const release = holdPendingChanges({ employeeId: owner, store, ids: ['a', 'temp_discredit_1'] });
        await updateStoredList<Item>(owner, store, serverList([{ id: 'a', text: 'Old' }]));
        expect(await readStoredList<Item>(owner, store)).toEqual([
            { id: 'a', text: 'New' },
            { id: 'temp_discredit_1', text: 'Temp' },
        ]);
        release();
        await updateStoredList<Item>(owner, store, serverList([{ id: 'a', text: 'Saved' }]));
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'a', text: 'Saved' }]);
    });

    it('lets the newest hold of the same item win', () => {
        expect(
            withPendingChanges(
                [{ id: 'a', text: 'Server' }],
                new Map([
                    ['a', { id: 'a', text: 'Second' }],
                    ['b', null],
                ]),
            ),
        ).toEqual([{ id: 'a', text: 'Second' }]);
    });

    it('releases on undo before the revert writes the item back', async () => {
        const owner = 'pending-undo';
        await updateStoredList<Item>(owner, store, serverList([{ id: 'a', text: 'A' }]));
        await updateStoredList<Item>(owner, store, () => []);
        const queued: EnqueueOptions[] = [];
        let reverted: Promise<void> | undefined;
        enqueueUndoable((options) => (queued.push(options), () => {}), {
            message: 'Discredit will be withdrawn',
            failure: 'Failed to withdraw discredit',
            commit: () => Promise.resolve(),
            revert: () => {
                reverted = updateStoredList<Item>(owner, store, (items) => [...items, { id: 'a', text: 'A' }]);
            },
            pending: [{ employeeId: owner, store, ids: ['a'] }],
        });
        queued[0]!.onUndo?.();
        await reverted;
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'a', text: 'A' }]);
    });

    it('releases the hold of a replaced toast and every hold when the queue is cleared', async () => {
        const owner = 'pending-replace';
        const both = serverList([
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
        ]);
        await updateStoredList<Item>(owner, store, both);
        const enqueue = () => () => {};
        const withdraw = async (id: string) => {
            await updateStoredList<Item>(owner, store, (items) => items.filter((item) => item.id !== id));
            enqueueUndoable(enqueue, {
                message: 'Discredit will be withdrawn',
                failure: 'Failed to withdraw discredit',
                commit: () => Promise.resolve(),
                replaceKey: 'same',
                pending: [{ employeeId: owner, store, ids: [id] }],
            });
        };
        await withdraw('a');
        await withdraw('b');
        await updateStoredList<Item>(owner, store, both);
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'a', text: 'A' }]);
        releaseAllPendingChanges();
        await updateStoredList<Item>(owner, store, both);
        expect(await readStoredList<Item>(owner, store)).toEqual([
            { id: 'a', text: 'A' },
            { id: 'b', text: 'B' },
        ]);
    });
});

describe('pending undo changes from the same device', () => {
    it('lets an undo write through a newer hold of the same record', async () => {
        const owner = 'pending-stacked';
        await updateStoredList<Item>(owner, store, serverList([{ id: 'a', text: 'Base' }]));
        const queued: EnqueueOptions[] = [];
        const enqueue = (options: EnqueueOptions) => (queued.push(options), () => {});
        const edit = async (text: string, previous: string) => {
            await updateStoredList<Item>(owner, store, () => [{ id: 'a', text }]);
            enqueueUndoable(enqueue, {
                message: 'Discredit will be updated',
                failure: 'Failed to update discredit',
                commit: () => Promise.resolve(),
                revert: () => void updateStoredList<Item>(owner, store, () => [{ id: 'a', text: previous }]),
                pending: [{ employeeId: owner, store, ids: ['a'] }],
            });
        };
        await edit('First', 'Base');
        await edit('Second', 'First');
        queued[0]!.onUndo?.();
        await updateStoredList<Item>(owner, store, serverList([{ id: 'a', text: 'Server' }]));
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'a', text: 'Base' }]);
        queued[1]!.onUndo?.();
    });

    it('stops holding temp rows once the request is sent so the real row is not doubled', async () => {
        const owner = 'pending-temp-commit';
        await updateStoredList<Item>(owner, store, () => [{ id: 'temp_discredit_9', text: 'New' }]);
        let created: Promise<void> | undefined;
        const queued: EnqueueOptions[] = [];
        enqueueUndoable((options) => (queued.push(options), () => {}), {
            message: 'Discredit will be created',
            failure: 'Failed to create discredit',
            commit: () => {
                created = updateStoredList<Item>(owner, store, () => [{ id: 'real', text: 'New' }]);
                return created;
            },
            pending: [{ employeeId: owner, store, ids: ['temp_discredit_9'] }],
        });
        await queued[0]!.onCommit?.();
        await created;
        expect(await readStoredList<Item>(owner, store)).toEqual([{ id: 'real', text: 'New' }]);
    });
});

describe('pending undo changes in search results', () => {
    it('hides held removals and swaps held edits without adding items the search did not return', async () => {
        const owner = 'pending-search';
        await updateStoredList<Item>(owner, store, () => [
            { id: 'a', text: 'Edited' },
            { id: 'c', text: 'Temp' },
        ]);
        const release = holdPendingChanges({ employeeId: owner, store, ids: ['a', 'b', 'c'] });
        await updateStoredList<Item>(owner, store, (items) => items);
        const results = [
            { id: 'a', text: 'Old', score: 1 },
            { id: 'b', text: 'Removed', score: 2 },
            { id: 'd', text: 'Other', score: 3 },
        ];
        expect(applyPendingChanges(owner, store, results)).toEqual([
            { id: 'a', text: 'Edited', score: 1 },
            { id: 'd', text: 'Other', score: 3 },
        ]);
        release();
        expect(applyPendingChanges(owner, store, results)).toBe(results);
    });
});
