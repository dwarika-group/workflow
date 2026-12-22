import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { applyPendingChanges, readStoredList } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { BROADCASTS_STORE, updateBroadcasts } from 'features/broadcasts/layout/Main/BroadcastLayout.cache';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type { Frequency } from 'components';

const item = (id: string, frequency?: Frequency): BroadcastItemData => ({
    id,
    employee_id: 'sender',
    broadcast: {
        is_scheduled: false,
        message: `Message ${id}`,
        recipient_ids: ['recipient'],
        cc_family: false,
        created_at: '2026-01-01T00:00:00Z',
        ...(frequency ? { frequency } : {}),
    },
});

const capture = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};

const ids = async (owner: string) =>
    (await readStoredList<BroadcastItemData>(owner, BROADCASTS_STORE)).map(({ id }) => id);

describe('broadcast undo holds', () => {
    it('keeps a scheduled temp broadcast through a refetch and after a queued commit', async () => {
        const owner = 'broadcast-schedule';
        await updateBroadcasts(owner, () => [item('a')]);
        const { queued, enqueue } = capture();
        const temp = item('temp_1');
        void updateBroadcasts(owner, (prev) => [temp, ...prev]);
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be scheduled',
            failure: 'Failed to schedule broadcast',
            commit: () => Promise.resolve(undefined),
            pending: [{ employeeId: owner, store: BROADCASTS_STORE, ids: ['temp_1'] }],
        });
        await updateBroadcasts(owner, () => [item('a')]);
        expect(await ids(owner)).toEqual(['a', 'temp_1']);
        await queued[0]!.onCommit?.();
        expect(await ids(owner)).toEqual(['a', 'temp_1']);
    });

    it('keeps a withdrawn broadcast hidden until undo restores it', async () => {
        const owner = 'broadcast-withdraw';
        await updateBroadcasts(owner, () => [item('a'), item('b')]);
        const { queued, enqueue } = capture();
        void updateBroadcasts(owner, (prev) => prev.filter(({ id }) => id !== 'b'));
        let reverted: Promise<void> | undefined;
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be withdrawn',
            failure: 'Failed to withdraw broadcast',
            commit: () => Promise.resolve(null),
            revert: () => {
                reverted = updateBroadcasts(owner, (prev) => [...prev, item('b')]);
            },
            pending: [{ employeeId: owner, store: BROADCASTS_STORE, ids: ['b'] }],
        });
        await updateBroadcasts(owner, () => [item('a'), item('b')]);
        expect(await ids(owner)).toEqual(['a']);
        queued[0]!.onUndo?.();
        await reverted;
        expect(await ids(owner)).toEqual(['a', 'b']);
    });

    it('keeps a discontinued broadcast without its frequency through a refetch', async () => {
        const owner = 'broadcast-discontinue';
        await updateBroadcasts(owner, () => [item('a', 'DAILY')]);
        const { enqueue } = capture();
        void updateBroadcasts(owner, (prev) =>
            prev.map((b) => ({ ...b, broadcast: { ...b.broadcast, frequency: undefined } })),
        );
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be discontinued',
            failure: 'Failed to discontinue broadcast',
            commit: () => Promise.resolve(item('a')),
            pending: [{ employeeId: owner, store: BROADCASTS_STORE, ids: ['a'] }],
        });
        await updateBroadcasts(owner, () => [item('a', 'DAILY')]);
        const [stored] = await readStoredList<BroadcastItemData>(owner, BROADCASTS_STORE);
        expect(stored?.broadcast.frequency).toBeUndefined();
    });

    it('applies a held withdraw and discontinue to refetched search hits', async () => {
        const owner = 'broadcast-search-held';
        await updateBroadcasts(owner, () => [item('a', 'DAILY'), item('b')]);
        const { queued, enqueue } = capture();
        void updateBroadcasts(owner, (prev) =>
            prev
                .filter(({ id }) => id !== 'b')
                .map((b) => ({ ...b, broadcast: { ...b.broadcast, frequency: undefined } })),
        );
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be discontinued',
            failure: 'Failed to discontinue broadcast',
            commit: () => Promise.resolve(item('a')),
            pending: [{ employeeId: owner, store: BROADCASTS_STORE, ids: ['a'] }],
        });
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be withdrawn',
            failure: 'Failed to withdraw broadcast',
            commit: () => Promise.resolve(null),
            pending: [{ employeeId: owner, store: BROADCASTS_STORE, ids: ['b'] }],
        });
        await readStoredList(owner, BROADCASTS_STORE);
        const hits = [item('a', 'DAILY'), item('b'), item('c', 'WEEKLY')];
        const shown = applyPendingChanges(owner, BROADCASTS_STORE, hits);
        expect(shown.map(({ id }) => id)).toEqual(['a', 'c']);
        expect(shown[0]?.broadcast.frequency).toBeUndefined();
        expect(shown[1]).toBe(hits[2]);
        await Promise.all(queued.map((options) => options.onCommit?.()));
        expect(applyPendingChanges(owner, BROADCASTS_STORE, hits)).toBe(hits);
    });

    it('leaves a search-only discontinue visible when no hold is passed', async () => {
        const owner = 'broadcast-search-only';
        await updateBroadcasts(owner, () => [item('a')]);
        const { enqueue } = capture();
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be discontinued',
            failure: 'Failed to discontinue broadcast',
            commit: () => Promise.resolve(item('s')),
            pending: [],
        });
        await readStoredList(owner, BROADCASTS_STORE);
        const hits = [item('s', 'DAILY')];
        expect(applyPendingChanges(owner, BROADCASTS_STORE, hits)).toBe(hits);
    });

    it('hides a held id the stored list does not have', async () => {
        const owner = 'broadcast-search-only-held';
        await updateBroadcasts(owner, () => [item('a')]);
        const { enqueue } = capture();
        enqueueUndoable(enqueue, {
            message: 'Broadcast will be discontinued',
            failure: 'Failed to discontinue broadcast',
            commit: () => Promise.resolve(item('s')),
            pending: [{ employeeId: owner, store: BROADCASTS_STORE, ids: ['s'] }],
        });
        await readStoredList(owner, BROADCASTS_STORE);
        expect(applyPendingChanges(owner, BROADCASTS_STORE, [item('s', 'DAILY')])).toEqual([]);
    });
});
