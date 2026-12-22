export type TimeOrder = 'NEW' | 'OLD';
export type NameOrder = 'ASC' | 'DSC';
export type SortOrder = TimeOrder | NameOrder;

const SORT_ORDERS: readonly SortOrder[] = ['NEW', 'OLD', 'ASC', 'DSC'];

export const SORT_ORDER_LABEL: Record<SortOrder, string> = {
    NEW: 'Newest',
    OLD: 'Oldest',
    ASC: 'Ascending',
    DSC: 'Descending',
};

export const isSortOrder = (value: unknown): value is SortOrder => SORT_ORDERS.includes(value as SortOrder);

export const isReversedOrder = (order: SortOrder): boolean => order === 'OLD' || order === 'DSC';

export const toTimeOrder = (order: SortOrder): TimeOrder => (isReversedOrder(order) ? 'OLD' : 'NEW');

export const toNameOrder = (order: SortOrder): NameOrder => (isReversedOrder(order) ? 'DSC' : 'ASC');

export const toSortKind = (order: SortOrder, alphabetical: boolean): SortOrder =>
    alphabetical ? toNameOrder(order) : toTimeOrder(order);

const FLIPPED_ORDER: Record<SortOrder, SortOrder> = { NEW: 'OLD', OLD: 'NEW', ASC: 'DSC', DSC: 'ASC' };

export const flipSortOrder = (order: SortOrder): SortOrder => FLIPPED_ORDER[order];
