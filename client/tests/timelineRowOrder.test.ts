import { describe, it, expect } from 'vitest';
import {
    compareTimelineRows,
    insertTimelineRow,
    sortTimelineRows,
} from 'features/chainlists/timeline/utility/rowOrder';

const row = (id: string, serial_number: number, created_at: string) => ({ id, serial_number, created_at });

const purchaseOrderTwo = row('po2', 2, '2026-11-04T06:00:00.000Z');
const earlierReceiving = row('r1', 1, '2026-11-04T07:11:00.000Z');
const laterReceiving = row('r2', 1, '2026-11-04T08:05:00.000Z');

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe('timeline row order', () => {
    it('puts the highest number first for Newest, and the latest entry first when numbers are equal', () => {
        expect(ids(sortTimelineRows([earlierReceiving, laterReceiving, purchaseOrderTwo], 'NEWEST'))).toEqual([
            'po2',
            'r2',
            'r1',
        ]);
    });

    it('reverses all of it for Oldest', () => {
        expect(ids(sortTimelineRows([laterReceiving, purchaseOrderTwo, earlierReceiving], 'OLDEST'))).toEqual([
            'r1',
            'r2',
            'po2',
        ]);
    });

    it('does not change the list it was given', () => {
        const rows = [earlierReceiving, laterReceiving];
        sortTimelineRows(rows, 'NEWEST');
        expect(ids(rows)).toEqual(['r1', 'r2']);
    });

    it('falls back to the id when the number and the time are the same', () => {
        const a = row('a', 1, '2026-11-04T07:11:00.000Z');
        const b = row('b', 1, '2026-11-04T07:11:00.000Z');
        expect(compareTimelineRows('OLDEST')(a, b)).toBeLessThan(0);
        expect(compareTimelineRows('NEWEST')(a, b)).toBeGreaterThan(0);
    });
});

describe('placing a new timeline row', () => {
    it('puts a new entry above the older entries that share its number', () => {
        expect(ids(insertTimelineRow([purchaseOrderTwo, earlierReceiving], laterReceiving, 'NEWEST'))).toEqual([
            'po2',
            'r2',
            'r1',
        ]);
    });

    it('puts a new highest number on top for Newest', () => {
        const third = row('po3', 3, '2026-11-04T09:00:00.000Z');
        expect(ids(insertTimelineRow([purchaseOrderTwo, laterReceiving], third, 'NEWEST'))).toEqual([
            'po3',
            'po2',
            'r2',
        ]);
    });

    it('puts a new entry at the end for Oldest', () => {
        expect(
            ids(
                insertTimelineRow(
                    [earlierReceiving, purchaseOrderTwo],
                    row('po3', 3, '2026-11-04T09:00:00.000Z'),
                    'OLDEST',
                ),
            ),
        ).toEqual(['r1', 'po2', 'po3']);
    });

    it('starts a list that was empty', () => {
        expect(ids(insertTimelineRow([], laterReceiving, 'NEWEST'))).toEqual(['r2']);
    });
});
