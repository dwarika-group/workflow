import { describe, expect, it } from 'vitest';
import { ensureBlankRowOnActiveTab } from 'components/Dialog/ContentDialog/ContentDialog.model';

const blankRecord = () => ({ name: '', number: '' });

describe('ensureBlankRowOnActiveTab', () => {
    it('appends one blank row when a live update empties the tab being viewed', () => {
        expect(ensureBlankRowOnActiveTab([], true, blankRecord)).toEqual([blankRecord()]);
    });

    it('leaves an emptied tab alone when it is not the one being viewed', () => {
        expect(ensureBlankRowOnActiveTab([], false, blankRecord)).toEqual([]);
    });

    it('never touches a tab that still has rows', () => {
        const rows = [{ name: 'PAN', number: 'ABCDE1234F' }];
        expect(ensureBlankRowOnActiveTab(rows, true, blankRecord)).toBe(rows);
        expect(ensureBlankRowOnActiveTab(rows, false, blankRecord)).toBe(rows);
    });

    it('builds the blank row only when it is needed and gives a fresh object each time', () => {
        let calls = 0;
        const createRow = () => ({ id: ++calls });
        ensureBlankRowOnActiveTab([{ id: 0 }], true, createRow);
        ensureBlankRowOnActiveTab([], false, createRow);
        expect(calls).toBe(0);
        const first = ensureBlankRowOnActiveTab([], true, createRow);
        const second = ensureBlankRowOnActiveTab([], true, createRow);
        expect(calls).toBe(2);
        expect(first[0]).not.toBe(second[0]);
    });
});
