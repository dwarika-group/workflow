import type { ReactNode } from 'react';
import { VirtualizedGrid } from 'layouts';

export const TIMETABLE_GRID_MIN = 385;

interface TimetableGridProps<T> {
    items: readonly T[];
    hasFab?: boolean;
    getKey?: (item: T, index: number) => string | number;
    renderItem: (item: T, index: number) => ReactNode;
}

export function TimetableGrid<T>({ items, hasFab, getKey, renderItem }: TimetableGridProps<T>) {
    return (
        <VirtualizedGrid
            items={items}
            minItemWidth={TIMETABLE_GRID_MIN}
            hasFab={hasFab}
            getKey={getKey}
            renderItem={renderItem}
        />
    );
}
