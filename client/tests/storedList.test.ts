import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { readStoredList, subscribeStore, updateStoredList } from 'services/indexedDb';

const store = 'ListChecklistUnplanned';
type Item = { id: string; name: string };

describe('stored lists', () => {
    it('puts new and changed records, deletes dropped ones and leaves the rest untouched', async () => {
        const owner = 'stored-list-diff';
        await updateStoredList<Item>(owner, store, () => [
            { id: 'a', name: 'A' },
            { id: 'b', name: 'B' },
        ]);
        const put = vi.spyOn(IDBObjectStore.prototype, 'put');
        await updateStoredList<Item>(owner, store, (items) => [
            ...items.filter(({ id }) => id === 'a'),
            { id: 'c', name: 'C' },
        ]);
        expect(put.mock.calls.map(([record]) => (record as Item).id)).toEqual(['c']);
        put.mockRestore();
        expect(await readStoredList<Item>(owner, store)).toEqual([
            { id: 'a', name: 'A' },
            { id: 'c', name: 'C' },
        ]);
    });

    it('tells subscribers of that owner and store after each write', async () => {
        const listener = vi.fn();
        const other = vi.fn();
        const unsubscribe = subscribeStore('stored-list-notify', store, listener);
        const unsubscribeOther = subscribeStore('someone-else', store, other);
        await updateStoredList<Item>('stored-list-notify', store, () => [{ id: 'a', name: 'A' }]);
        expect(listener).toHaveBeenCalledTimes(1);
        expect(other).not.toHaveBeenCalled();
        unsubscribe();
        unsubscribeOther();
        await updateStoredList<Item>('stored-list-notify', store, () => []);
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('keeps temp records for the page that wrote them and clears them when the database opens again', async () => {
        const owner = 'stored-list-temp';
        await updateStoredList<Item>(owner, store, () => [
            { id: 'real', name: 'Real' },
            { id: 'temp_1', name: 'Pending' },
        ]);
        expect((await readStoredList<Item>(owner, store)).map(({ id }) => id)).toEqual(['real', 'temp_1']);
        vi.resetModules();
        const reopened = await import('services/indexedDb');
        expect((await reopened.readStoredList<Item>(owner, store)).map(({ id }) => id)).toEqual(['real']);
    });
});
