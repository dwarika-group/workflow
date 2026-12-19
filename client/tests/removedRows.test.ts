import { describe, it, expect, afterEach } from 'vitest';
import {
    getRemovedRows,
    isTemporaryRowId,
    queueRowRemoval,
    restoreRemovedRow,
} from 'features/chainlists/shared/utility/removedRows';
import { withoutRemovedRows } from 'features/chainlists/timeline/series/TimelineView.model';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

afterEach(() => [...getRemovedRows().keys()].forEach(restoreRemovedRow));

const details = { blueprintId: 'b1', serialNumber: 3, formData: [] };
const toasts = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};
const row = (id: string) => ({ id }) as TaskRow;

describe('deleting an entry', () => {
    it('hides it everywhere at once and asks only once', () => {
        const { queued, enqueue } = toasts();
        queueRowRemoval({ rowId: 'r1', row: details, remove: () => Promise.resolve(), enqueue });
        queueRowRemoval({ rowId: 'r1', row: details, remove: () => Promise.resolve(), enqueue });
        expect(getRemovedRows().get('r1')).toMatchObject({ settled: false });
        expect(queued).toHaveLength(1);
    });

    it('brings back only the undone entry', () => {
        const { queued, enqueue } = toasts();
        queueRowRemoval({ rowId: 'r1', row: details, remove: () => Promise.resolve(), enqueue });
        queueRowRemoval({ rowId: 'r2', row: details, remove: () => Promise.resolve(), enqueue });
        queued[0]!.onUndo!();
        expect([...getRemovedRows().keys()]).toEqual(['r2']);
    });

    it('stays hidden after the server deletes it, and stops counting as pending', async () => {
        const { queued, enqueue } = toasts();
        queueRowRemoval({ rowId: 'r1', row: details, remove: () => Promise.resolve(), enqueue });
        await queued[0]!.onCommit!();
        expect(getRemovedRows().get('r1')).toMatchObject({ settled: true });
    });

    it('comes back and explains when the server refuses', async () => {
        const { queued, enqueue } = toasts();
        queueRowRemoval({ rowId: 'r1', row: details, remove: () => Promise.reject(new Error('Refused.')), enqueue });
        await expect(queued[0]!.onCommit!()).rejects.toThrow('Refused.');
        expect(getRemovedRows().has('r1')).toBe(false);
        expect(queued[1]).toMatchObject({ message: 'Refused.', immediate: true });
    });
});

describe('hiding deleted entries from the timeline', () => {
    const buckets = {
        p1: { b1: { rows: [row('r1'), row('r2')] }, b2: { rows: [row('r3')] } },
        p2: { b1: { rows: [] } },
    };

    it('keeps everything untouched when nothing is being deleted', () => {
        expect(withoutRemovedRows(buckets, new Map())).toBe(buckets);
        expect(withoutRemovedRows(buckets, new Map([['other', {}]]))).toBe(buckets);
    });

    it('rebuilds only the bucket that lost an entry', () => {
        const next = withoutRemovedRows(buckets, new Map([['r1', {}]]));
        expect(next.p1!.b1!.rows.map((r) => r.id)).toEqual(['r2']);
        expect(next.p1!.b2).toBe(buckets.p1.b2);
        expect(next.p2).toBe(buckets.p2);
    });
});

it('recognises entries that are not saved yet', () => {
    expect(isTemporaryRowId('temp_row_123')).toBe(true);
    expect(isTemporaryRowId('cmw8ty3ql007avqijxrx4dwqy')).toBe(false);
});
