import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { getAllRecords, mergeRecords, putRecord, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import {
    cacheTimetableItem,
    getCachedTimetable,
    reconcileCachedTimetable,
} from 'providers/CalendarProvider/CalendarProvider.cache';

const STORE: IndexedDbStore = 'DataEmployees';
const OWNER = 'owner-1';

interface Row {
    id: string;
    name?: string;
    blueprint_id?: string;
    points?: unknown[];
    created_at: number;
    updated_at: number;
}

const seed = (rows: Array<Partial<Row> & { id: string }>) => mergeRecords<Row>(OWNER, STORE, rows);
const idsIn = async () => (await getAllRecords<Row>(OWNER, STORE)).map((r) => r.id).sort();

beforeEach(async () => {
    const existing = await getAllRecords<Row>(OWNER, STORE);
    if (existing.length > 0) await reconcileRecords<Row>(OWNER, STORE, []);
});

describe('mergeRecords', () => {
    it('can insert a create response without overwriting a newer cached record', async () => {
        await seed([{ id: 'existing', name: 'Newer update' }]);

        await mergeRecords<Row>(
            OWNER,
            STORE,
            [
                { id: 'existing', name: 'Create response' },
                { id: 'new', name: 'Create response' },
            ],
            true,
        );

        const rows = await getAllRecords<Row>(OWNER, STORE);
        expect(rows.map(({ id, name }) => ({ id, name }))).toEqual([
            { id: 'existing', name: 'Newer update' },
            { id: 'new', name: 'Create response' },
        ]);
    });
});

describe('reconcileRecords', () => {
    it('drops cached records the response no longer contains', async () => {
        await seed([
            { id: 'a', name: 'A' },
            { id: 'b', name: 'B' },
            { id: 'c', name: 'C' },
        ]);
        expect(await idsIn()).toEqual(['a', 'b', 'c']);

        await reconcileRecords<Row>(OWNER, STORE, [
            { id: 'a', name: 'A' },
            { id: 'c', name: 'C' },
        ]);

        expect(await idsIn()).toEqual(['a', 'c']);
    });

    it('inserts records the cache did not have', async () => {
        await seed([{ id: 'a', name: 'A' }]);
        await reconcileRecords<Row>(OWNER, STORE, [
            { id: 'a', name: 'A' },
            { id: 'z', name: 'Z' },
        ]);
        expect(await idsIn()).toEqual(['a', 'z']);
    });

    it('updates records that are still present', async () => {
        await seed([{ id: 'a', name: 'old' }]);
        await reconcileRecords<Row>(OWNER, STORE, [{ id: 'a', name: 'new' }]);
        const rows = await getAllRecords<Row>(OWNER, STORE);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.name).toBe('new');
    });

    it('preserves created_at while refreshing updated_at', async () => {
        await seed([{ id: 'a', name: 'A' }]);
        const before = (await getAllRecords<Row>(OWNER, STORE))[0]!;
        await new Promise((r) => setTimeout(r, 2));
        await reconcileRecords<Row>(OWNER, STORE, [{ id: 'a', name: 'A2' }]);
        const after = (await getAllRecords<Row>(OWNER, STORE))[0]!;
        expect(after.created_at).toBe(before.created_at);
        expect(after.updated_at).toBeGreaterThanOrEqual(before.updated_at);
    });

    it('empties the store when the response is empty', async () => {
        await seed([{ id: 'a' }, { id: 'b' }]);
        await reconcileRecords<Row>(OWNER, STORE, []);
        expect(await idsIn()).toEqual([]);
    });

    it('only deletes within the given scope, leaving other partitions intact', async () => {
        await seed([
            { id: 'b1-1', blueprint_id: 'b1' },
            { id: 'b1-2', blueprint_id: 'b1' },
            { id: 'b2-1', blueprint_id: 'b2' },
        ]);

        await reconcileRecords<Row>(
            OWNER,
            STORE,
            [{ id: 'b1-1', blueprint_id: 'b1' }],
            (existing) => existing.blueprint_id === 'b1',
        );

        expect(await idsIn()).toEqual(['b1-1', 'b2-1']);
    });

    it('leaves out-of-scope records alone even when the response is empty', async () => {
        await seed([{ id: 'tab:1' }, { id: 'row-1', points: [] }]);

        await reconcileRecords<Row>(OWNER, STORE, [], (existing) => 'points' in existing);

        expect(await idsIn()).toEqual(['tab:1']);
    });
});

describe('replaceByIdStable', () => {
    it('drops items the response no longer contains, unlike a naive id-merge', async () => {
        const { replaceByIdStable } = await import('utils/pagination');
        const naiveMergeByIdStable = <T extends { id: string }>(prev: T[], items: T[]) => {
            const ids = new Set(items.map((i) => i.id));
            return [...prev.filter((i) => !ids.has(i.id)), ...items];
        };
        const prev = [{ id: 'a' }, { id: 'stale' }];
        const fresh = [{ id: 'a' }];
        const eq = (a: { id: string }, b: { id: string }) => a.id === b.id;

        expect(naiveMergeByIdStable(prev, fresh).map((i) => i.id)).toEqual(['stale', 'a']);
        expect(replaceByIdStable(prev, fresh, eq).map((i) => i.id)).toEqual(['a']);
    });

    it('preserves object identity for unchanged items so memoised rows do not re-render', async () => {
        const { replaceByIdStable } = await import('utils/pagination');
        const eq = (a: { id: string; n: number }, b: { id: string; n: number }) => a.n === b.n;
        const kept = { id: 'a', n: 1 };
        const out = replaceByIdStable([kept], [{ id: 'a', n: 1 }], eq);
        expect(out[0]).toBe(kept);
    });
});

it('reconciles the timetable registry across years, including a missed withdrawal', async () => {
    const closure = {
        id: 'closure-current',
        date: '2026-12-10',
        employee_id: 'employee',
        status: 'CLOSED' as const,
        note: 'Office closed',
    };
    const withdrawn = { ...closure, id: 'closure-withdrawn', date: '2027-01-15' };
    const future = { ...closure, id: 'closure-future', date: '2028-01-10' };
    await cacheTimetableItem(OWNER, 'closure', closure);
    await cacheTimetableItem(OWNER, 'closure', withdrawn);
    await reconcileCachedTimetable(OWNER, 'closure', [closure, future]);
    const cached = await getCachedTimetable(OWNER, 'closure');
    expect(cached).toHaveLength(2);
    expect(cached).toEqual(expect.arrayContaining([closure, future]));
});

it('never restores undo previews from the entity stores', async () => {
    const stores = [
        'DataChecklistRepeating',
        'DataChainlistTimeline',
        'DataPerformanceDiscredits',
        'DataPipelineRepeating',
    ] as const;
    for (const store of stores) {
        await putRecord<Row>(OWNER, store, { id: 'temp_put' });
        await mergeRecords<Row>(OWNER, store, [{ id: 'temp_merge' }]);
        await reconcileRecords<Row>(OWNER, store, [{ id: 'confirmed' }, { id: 'temp_snapshot' }]);
        expect((await getAllRecords<Row>(OWNER, store)).map(({ id }) => id)).toEqual(['confirmed']);
    }
});
