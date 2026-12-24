import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readStoredList } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { STORAGE_STORE, updateStorageFiles } from 'features/storage/layout/Main/StorageLayout.cache';
import type { StorageItemData } from 'features/storage/series/Main/StorageItem.types';

const item = (id: string, name = `File ${id}`): StorageItemData => ({
    id,
    employee_id: 'owner',
    name,
    size: 10,
    mime: 'text/plain',
    public: false,
    recipient_ids: [],
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
});

const capture = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};

const ids = async (owner: string) =>
    (await readStoredList<StorageItemData>(owner, STORAGE_STORE.OWNED)).map(({ id }) => id);

describe('storage undo holds', () => {
    it('keeps a removed file hidden through a refetch until undo restores it', async () => {
        const owner = 'storage-remove';
        await updateStorageFiles(owner, 'OWNED', () => [item('a'), item('b')]);
        const { queued, enqueue } = capture();
        void updateStorageFiles(owner, 'OWNED', (prev) => prev.filter(({ id }) => id !== 'b'));
        let reverted: Promise<void> | undefined;
        enqueueUndoable(enqueue, {
            message: 'File will be removed',
            failure: 'Failed to remove file',
            commit: () => Promise.resolve(null),
            revert: () => {
                reverted = updateStorageFiles(owner, 'OWNED', (prev) => [...prev, item('b')]);
            },
            pending: [{ employeeId: owner, store: STORAGE_STORE.OWNED, ids: ['b'] }],
        });
        await updateStorageFiles(owner, 'OWNED', () => [item('a'), item('b')]);
        expect(await ids(owner)).toEqual(['a']);
        queued[0]!.onUndo?.();
        await reverted;
        expect(await ids(owner)).toEqual(['a', 'b']);
    });

    it('keeps a removed file gone after the commit succeeds', async () => {
        const owner = 'storage-remove-commit';
        await updateStorageFiles(owner, 'OWNED', () => [item('a'), item('b')]);
        const { queued, enqueue } = capture();
        void updateStorageFiles(owner, 'OWNED', (prev) => prev.filter(({ id }) => id !== 'b'));
        enqueueUndoable(enqueue, {
            message: 'File will be removed',
            failure: 'Failed to remove file',
            commit: () => Promise.resolve(null),
            onSuccess: () => void updateStorageFiles(owner, 'OWNED', (prev) => prev.filter(({ id }) => id !== 'b')),
            pending: [{ employeeId: owner, store: STORAGE_STORE.OWNED, ids: ['b'] }],
        });
        await queued[0]!.onCommit?.();
        await updateStorageFiles(owner, 'OWNED', (prev) => prev);
        expect(await ids(owner)).toEqual(['a']);
    });

    it('keeps an optimistic rename through a refetch', async () => {
        const owner = 'storage-rename';
        await updateStorageFiles(owner, 'OWNED', () => [item('a', 'Old.txt')]);
        const { enqueue } = capture();
        void updateStorageFiles(owner, 'OWNED', (prev) => prev.map((file) => ({ ...file, name: 'New.txt' })));
        enqueueUndoable(enqueue, {
            message: 'File will be renamed',
            failure: 'Failed to rename file',
            commit: () => Promise.resolve(undefined),
            pending: [{ employeeId: owner, store: STORAGE_STORE.OWNED, ids: ['a'] }],
        });
        await updateStorageFiles(owner, 'OWNED', () => [item('a', 'Old.txt')]);
        const [stored] = await readStoredList<StorageItemData>(owner, STORAGE_STORE.OWNED);
        expect(stored?.name).toBe('New.txt');
    });

    it('keeps Owned and Received lists in separate stores', async () => {
        const owner = 'storage-stores';
        await updateStorageFiles(owner, 'OWNED', () => [item('mine')]);
        await updateStorageFiles(owner, 'RECEIVED', () => [{ ...item('theirs'), suspended: true } as StorageItemData]);
        expect(await ids(owner)).toEqual(['mine']);
        expect((await readStoredList<StorageItemData>(owner, STORAGE_STORE.RECEIVED)).map(({ id }) => id)).toEqual([
            'theirs',
        ]);
    });
});
