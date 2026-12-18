import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { createEntityCache } from 'services/entityCache';
import { getAllRecords, getRecord, putRecord } from 'services/indexedDb';
import { getCachedDevices, reconcileCachedDevices } from 'features/attendance/devices/Device.cache';
import { DISPUTES_STORE, scopedDisputes, storeDisputes } from 'features/performance/disputes/Disputes.cache';
import type { StoredDispute } from 'features/performance/disputes/Disputes.cache';
import type { IndexedDbStore } from 'services/indexedDb';

const STORE: IndexedDbStore = 'DataAttendanceDevices';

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

it('reconciles attendance picker options and clears Wi-Fi credentials from earlier records', async () => {
    const owner = 'owner-attendance-options';
    const device = { id: 'device', name: 'Clock', timezone: 'Asia/Kolkata' };
    await putRecord<typeof device & { wifi_password: string; created_at: number; updated_at: number }>(
        owner,
        'DataAttendanceDevices',
        { ...device, wifi_password: 'legacy-secret' },
    );
    expect(await getCachedDevices(owner)).toEqual([device]);

    await reconcileCachedDevices(owner, [{ ...device, name: 'New name' }]);
    expect(await getRecord(owner, 'DataAttendanceDevices', device.id)).toMatchObject({
        name: 'New name',
        wifi_password: undefined,
    });
});

it('stores Disputes per employee and shows only the report range', async () => {
    const owner = 'owner-disputes';
    const dispute = (id: string, planned_at: string) => ({
        id,
        doer_id: 'doer',
        name: id,
        serial_number: null,
        step_number: null,
        source: 'Checklists/Unplanned',
        planned_at,
        status: 'PENDING' as const,
    });
    const week = { employeeId: 'employee', from: '2026-12-01', to: '2026-12-07' };
    await storeDisputes(
        owner,
        week,
        [dispute('early', '2026-12-02T00:00:00.000Z'), dispute('late', '2026-12-06T00:00:00.000Z')],
        true,
    );
    await storeDisputes(owner, { ...week, employeeId: 'other' }, [dispute('early', '2026-12-02T00:00:00.000Z')], true);
    const records = await getAllRecords<StoredDispute>(owner, DISPUTES_STORE);
    expect(scopedDisputes(records, week, 'NEWEST').map(({ id }) => id)).toEqual(['late', 'early']);
    expect(scopedDisputes(records, { ...week, to: '2026-12-03' }, 'NEWEST').map(({ id }) => id)).toEqual(['early']);

    await storeDisputes(owner, { ...week, to: '2026-12-03' }, [], true);
    const kept = await getAllRecords<StoredDispute>(owner, DISPUTES_STORE);
    expect(scopedDisputes(kept, week, 'OLDEST').map(({ id }) => id)).toEqual(['late']);
    expect(scopedDisputes(kept, { ...week, employeeId: 'other' }, 'OLDEST').map(({ id }) => id)).toEqual(['early']);
    expect(await getAllRecords('another-owner', DISPUTES_STORE)).toEqual([]);
});
