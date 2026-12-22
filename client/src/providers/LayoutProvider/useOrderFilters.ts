import { useMemo } from 'react';
import { toNameOrder, toTimeOrder } from 'utils/sortOrder';
import type { NameFilters, SearchFilters, TimeFilters } from './LayoutProvider.types';

export const useTimeFilters = ({ order }: SearchFilters): TimeFilters => {
    const timeOrder = toTimeOrder(order);
    return useMemo(() => ({ order: timeOrder }), [timeOrder]);
};

export const useNameFilters = ({ order }: SearchFilters): NameFilters => {
    const nameOrder = toNameOrder(order);
    return useMemo(() => ({ order: nameOrder }), [nameOrder]);
};
