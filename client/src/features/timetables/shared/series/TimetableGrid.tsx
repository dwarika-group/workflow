import type { ReactNode } from 'react';
import { VirtualizedGrid } from 'layouts';
import { useLocalPagination } from 'hooks/useLocalPagination';

export const TIMETABLE_GRID_MIN = 385;

interface TimetableGridProps<T> {
    items: readonly T[];
    hasFab?: boolean;
    resetKey?: string;
    getKey?: (item: T, index: number) => string | number;
    renderItem: (item: T, index: number) => ReactNode;
}

export function TimetableGrid<T>({ items, hasFab, resetKey, getKey, renderItem }: TimetableGridProps<T>) {
    const { visibleItems, hasNextPage, loadMore } = useLocalPagination('TIMETABLES', items, resetKey);
    return (
        <VirtualizedGrid
            key={resetKey}
            items={visibleItems}
            hasNextPage={hasNextPage}
            onLoadMore={loadMore}
            minItemWidth={TIMETABLE_GRID_MIN}
            hasFab={hasFab}
            getKey={getKey}
            renderItem={renderItem}
        />
    );
}
