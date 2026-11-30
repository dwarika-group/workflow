import { describe, expect, it } from 'vitest';
import {
    dealMasonryColumns,
    getMasonryColumnCount,
    getResponsiveGridColumns,
    isSameMasonryPlacement,
} from 'layouts/grid.model';

const ids = (count: number, prefix = 'c') => Array.from({ length: count }, (_, i) => `${prefix}${i}`);
const identity = (item: string) => item;
const columnIds = (deal: ReturnType<typeof dealMasonryColumns<string>>) =>
    deal.columns.map((column) => column.map((entry) => entry.item));

describe('responsive card grids', () => {
    it('uses one CSS grid column on compact screens and fits cards at wider breakpoints', () => {
        expect(getResponsiveGridColumns(385)).toEqual({
            xs: 'minmax(0, 1fr)',
            sm: 'repeat(auto-fill, minmax(min(385px, 100%), 1fr))',
        });
        expect(getResponsiveGridColumns(260, 'auto-fit').xs).toBe('minmax(0, 1fr)');
    });

    it('uses one masonry column on compact screens even when two cards could fit', () => {
        expect(getMasonryColumnCount(400, 12, 180, true)).toBe(1);
        expect(getMasonryColumnCount(400, 12, 180)).toBe(2);
    });
});

describe('getMasonryColumnCount', () => {
    it('fits as many minimum-width columns as the row has room for, counting the gaps', () => {
        expect(getMasonryColumnCount(1376, 12, 560)).toBe(2);
        expect(getMasonryColumnCount(1132, 12, 560)).toBe(2);
        expect(getMasonryColumnCount(1131, 12, 560)).toBe(1);
        expect(getMasonryColumnCount(2000, 12, 560)).toBe(3);
    });

    it('is always at least one column, even when the row is unmeasured or narrower than a card', () => {
        expect(getMasonryColumnCount(0, 12, 560)).toBe(1);
        expect(getMasonryColumnCount(300, 12, 560)).toBe(1);
        expect(getMasonryColumnCount(Number.NaN, 12, 560)).toBe(1);
    });
});

describe('dealMasonryColumns — a fresh list', () => {
    it('is dealt round-robin, exactly like MasonryGrid does for Blueprints', () => {
        const deal = dealMasonryColumns(ids(7), 3, identity);
        expect(columnIds(deal)).toEqual([
            ['c0', 'c3', 'c6'],
            ['c1', 'c4'],
            ['c2', 'c5'],
        ]);
    });

    it('keeps every card exactly once, in list order inside its column, carrying its list index', () => {
        const deal = dealMasonryColumns(ids(9), 2, identity);
        expect(deal.columns.flat()).toHaveLength(9);
        for (const column of deal.columns) {
            const indexes = column.map((entry) => entry.index);
            expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
        }
        expect(deal.columns[1]!.map((entry) => entry.index)).toEqual([1, 3, 5, 7]);
    });

    it('handles an empty list and a single column', () => {
        expect(dealMasonryColumns([], 2, identity).columns).toEqual([[], []]);
        expect(columnIds(dealMasonryColumns(ids(3), 1, identity))).toEqual([['c0', 'c1', 'c2']]);
    });
});

describe('dealMasonryColumns — a live list', () => {
    const initial = dealMasonryColumns(ids(10), 2, identity);
    const columnOf = (deal: typeof initial, key: string) => deal.placement.get(key);

    it('leaves every card in its column when a card is prepended, and puts the newcomer on the leftmost shortest column', () => {
        const next = dealMasonryColumns(['new', ...ids(10)], 2, identity, initial.placement);
        for (const key of ids(10)) expect(columnOf(next, key)).toBe(columnOf(initial, key));
        expect(columnOf(next, 'new')).toBe(0);
    });

    it('sends a newcomer to the shorter column when the columns are uneven', () => {
        const uneven = dealMasonryColumns(ids(9), 2, identity);
        const next = dealMasonryColumns(['new', ...ids(9)], 2, identity, uneven.placement);
        expect(columnOf(next, 'new')).toBe(1);
        expect(next.columns.map((column) => column.length)).toEqual([5, 5]);
    });

    it('moves nobody when a card is removed from the middle of the list', () => {
        const remaining = ids(10).filter((key) => key !== 'c4');
        const next = dealMasonryColumns(remaining, 2, identity, initial.placement);
        for (const key of remaining) expect(columnOf(next, key)).toBe(columnOf(initial, key));
    });

    it('moves nobody when another page is appended, and fills the shorter column first', () => {
        const uneven = dealMasonryColumns(ids(5), 2, identity);
        const next = dealMasonryColumns([...ids(5), 'p0', 'p1'], 2, identity, uneven.placement);
        for (const key of ids(5)) expect(columnOf(next, key)).toBe(columnOf(uneven, key));
        expect(columnOf(next, 'p0')).toBe(1);
        expect(columnOf(next, 'p1')).toBe(0);
    });

    it('tolerates a little lopsidedness instead of reshuffling the list', () => {
        const big = dealMasonryColumns(ids(20), 2, identity);
        const remaining = ids(20).filter((key) => key !== 'c0' && key !== 'c2' && key !== 'c4');
        const next = dealMasonryColumns(remaining, 2, identity, big.placement);
        for (const key of remaining) expect(columnOf(next, key)).toBe(columnOf(big, key));
        expect(next.columns.map((column) => column.length)).toEqual([7, 10]);
    });

    it('deals the list out afresh once removals leave the columns too lopsided', () => {
        const big = dealMasonryColumns(ids(20), 2, identity);
        const remaining = ids(20).filter((_, i) => i % 2 === 1 || i >= 10);
        const next = dealMasonryColumns(remaining, 2, identity, big.placement);
        const fresh = dealMasonryColumns(remaining, 2, identity);
        expect(next.columns.map((column) => column.length)).toEqual([8, 7]);
        expect(isSameMasonryPlacement(next.placement, fresh.placement)).toBe(true);
    });

    it('allows a short list no slack: leftovers of one column are dealt side by side', () => {
        const short = dealMasonryColumns(ids(4), 2, identity);
        const next = dealMasonryColumns(['c0', 'c2'], 2, identity, short.placement);
        expect(columnIds(next)).toEqual([['c0'], ['c2']]);
    });

    it('forgets cards that are gone, so a card that returns is placed afresh', () => {
        const without = dealMasonryColumns(ids(10).slice(1), 2, identity, initial.placement);
        expect(without.placement.has('c0')).toBe(false);
        expect(without.placement.size).toBe(9);
    });

    it('ignores placements made for more columns than there are now', () => {
        const three = dealMasonryColumns(ids(9), 3, identity);
        const two = dealMasonryColumns(ids(9), 2, identity, three.placement);
        expect(two.columns).toHaveLength(2);
        expect(two.columns.flat()).toHaveLength(9);
        expect([...two.placement.values()].every((column) => column < 2)).toBe(true);
    });
});

describe('isSameMasonryPlacement', () => {
    const base = new Map([
        ['a', 0],
        ['b', 1],
    ]);

    it('is true only for the same cards in the same columns', () => {
        expect(isSameMasonryPlacement(base, new Map(base))).toBe(true);
        expect(isSameMasonryPlacement(base, new Map([['a', 0]]))).toBe(false);
        expect(
            isSameMasonryPlacement(
                base,
                new Map([
                    ['a', 1],
                    ['b', 1],
                ]),
            ),
        ).toBe(false);
        expect(
            isSameMasonryPlacement(
                base,
                new Map([
                    ['a', 0],
                    ['c', 1],
                ]),
            ),
        ).toBe(false);
    });
});
