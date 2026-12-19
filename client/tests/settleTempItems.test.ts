import { describe, expect, it } from 'vitest';
import { settleTempItems } from 'utils/pagination';

type Item = { id: string; name: string };

describe('settleTempItems', () => {
    it('swaps each temp for its created item in place', () => {
        const prev = [
            { id: 'temp_1', name: 'A' },
            { id: 'old', name: 'Old' },
            { id: 'temp_2', name: 'B' },
        ];
        const created = [
            { id: 'a', name: 'A' },
            { id: 'b', name: 'B' },
        ];
        expect(settleTempItems<Item>(prev, ['temp_1', 'temp_2'], created)).toEqual([
            { id: 'a', name: 'A' },
            { id: 'old', name: 'Old' },
            { id: 'b', name: 'B' },
        ]);
    });

    it('drops the temp when a socket event already added the real item', () => {
        const prev = [
            { id: 'a', name: 'A' },
            { id: 'temp_1', name: 'A ' },
        ];
        expect(settleTempItems<Item>(prev, ['temp_1'], [{ id: 'a', name: 'A' }])).toEqual([{ id: 'a', name: 'A' }]);
    });

    it('adds the created item once when the temp is already gone', () => {
        const prev = [{ id: 'old', name: 'Old' }];
        const settled = settleTempItems<Item>(prev, ['temp_1'], [{ id: 'a', name: 'A' }]);
        expect(settled).toEqual([
            { id: 'a', name: 'A' },
            { id: 'old', name: 'Old' },
        ]);
        expect(settleTempItems<Item>(settled, ['temp_1'], [{ id: 'a', name: 'A' }])).toEqual(settled);
    });
});
