import { describe, expect, it, vi } from 'vitest';
import {
    SORT_ORDER_LABEL,
    flipSortOrder,
    isSortOrder,
    toNameOrder,
    toSortKind,
    toTimeOrder,
    type SortOrder,
} from 'utils/sortOrder';

const stored = vi.hoisted(() => ({ record: undefined as unknown }));

vi.mock('services/indexedDb', () => ({
    getRecord: async () => stored.record,
    getAllRecords: async () => [],
    putRecord: async () => undefined,
    deleteRecords: async () => undefined,
}));

const { getSearchFilters } = await import('hooks/useSearchHistory');

describe('sort order', () => {
    it('flips within its own kind', () => {
        expect(flipSortOrder('NEW')).toBe('OLD');
        expect(flipSortOrder('OLD')).toBe('NEW');
        expect(flipSortOrder('ASC')).toBe('DSC');
        expect(flipSortOrder('DSC')).toBe('ASC');
    });

    it('keeps the toggle position when the sort kind changes', () => {
        expect(toNameOrder('NEW')).toBe('ASC');
        expect(toNameOrder('OLD')).toBe('DSC');
        expect(toTimeOrder('ASC')).toBe('NEW');
        expect(toTimeOrder('DSC')).toBe('OLD');
        const orders: SortOrder[] = ['NEW', 'OLD', 'ASC', 'DSC'];
        expect(orders.map((order) => toSortKind(order, true))).toEqual(['ASC', 'DSC', 'ASC', 'DSC']);
        expect(orders.map((order) => toSortKind(order, false))).toEqual(['NEW', 'OLD', 'NEW', 'OLD']);
    });

    it('labels every order', () => {
        expect(SORT_ORDER_LABEL).toEqual({ NEW: 'Newest', OLD: 'Oldest', ASC: 'Ascending', DSC: 'Descending' });
    });

    it('accepts only the four orders', () => {
        expect(['NEW', 'OLD', 'ASC', 'DSC'].every(isSortOrder)).toBe(true);
        expect(['NEWEST', 'OLDEST', 'DESC', '', null, undefined, 1].some(isSortOrder)).toBe(false);
    });

    it('drops a saved order that is not valid', async () => {
        stored.record = { id: 'EMPLOYEES', order: 'DSC' };
        expect(await getSearchFilters('employee', 'EMPLOYEES')).toEqual({ order: 'DSC' });
        stored.record = { id: 'EMPLOYEES', order: 'OLDEST' };
        expect(await getSearchFilters('employee', 'EMPLOYEES')).toBeNull();
        stored.record = undefined;
        expect(await getSearchFilters('employee', 'EMPLOYEES')).toBeNull();
    });
});
