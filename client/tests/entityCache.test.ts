import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { createEntityCache } from 'services/entityCache';
import type { IndexedDbStore } from 'services/indexedDb';

const STORE: IndexedDbStore = 'DataEmployees';

interface Item {
    id: string;
    label: string;
    created_at: string;
}

type ItemRecord = Omit<Item, 'created_at'> & {
    item_created_at: string;
    created_at: number;
    updated_at: number;
};

const cache = createEntityCache<Item, ItemRecord>({
    store: STORE,
    toRecord: (item) => {
        const { created_at, ...rest } = item;
        return { ...rest, item_created_at: created_at };
    },
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, item_created_at, ...rest }) => ({
        ...rest,
        created_at: item_created_at,
    }),
});

describe('createEntityCache', () => {
    it('round-trips items through toRecord/fromRecord, remapping the colliding timestamp field', async () => {
        await cache.cacheAll('owner-roundtrip', [{ id: 'a', label: 'A', created_at: '2024-01-01' }]);
        const all = await cache.getAll('owner-roundtrip');
        expect(all).toEqual([{ id: 'a', label: 'A', created_at: '2024-01-01' }]);
    });

    it('cacheOne stores a single item alongside existing ones', async () => {
        await cache.cacheAll('owner-cacheone', [{ id: 'x', label: 'X', created_at: '2024-01-01' }]);
        await cache.cacheOne('owner-cacheone', { id: 'y', label: 'Y', created_at: '2024-01-02' });
        const ids = (await cache.getAll('owner-cacheone')).map((i) => i.id).sort();
        expect(ids).toEqual(['x', 'y']);
    });

    it('remove drops a single item, removeMany drops several', async () => {
        await cache.cacheAll('owner-remove', [
            { id: 'p', label: 'P', created_at: '2024-01-01' },
            { id: 'q', label: 'Q', created_at: '2024-01-01' },
            { id: 'r', label: 'R', created_at: '2024-01-01' },
        ]);
        await cache.remove('owner-remove', 'p');
        await cache.removeMany('owner-remove', ['q', 'r']);
        expect(await cache.getAll('owner-remove')).toEqual([]);
    });

    it('reconcile drops items missing from the fresh list, scoped by the isInScope predicate', async () => {
        await cache.cacheAll('owner-reconcile', [
            { id: 'in-1', label: 'in-1', created_at: '2024-01-01' },
            { id: 'in-2', label: 'in-2', created_at: '2024-01-01' },
            { id: 'out-of-scope', label: 'out', created_at: '2024-01-01' },
        ]);

        await cache.reconcile(
            'owner-reconcile',
            [{ id: 'in-1', label: 'in-1', created_at: '2024-01-01' }],
            (existing) => existing.id.startsWith('in-'),
        );

        const ids = (await cache.getAll('owner-reconcile')).map((i) => i.id).sort();
        expect(ids).toEqual(['in-1', 'out-of-scope']);
    });
});
