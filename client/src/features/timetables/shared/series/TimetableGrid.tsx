import type { ReactNode } from 'react';
import { VirtualizedGrid } from 'layouts';

interface TimetableGridProps<T> {
    items: readonly T[];
    hasFab?: boolean;
    getKey?: (item: T, index: number) => string | number;
    renderItem: (item: T, index: number) => ReactNode;
}

export function TimetableGrid<T>({ items, hasFab, getKey, renderItem }: TimetableGridProps<T>) {
    return <VirtualizedGrid items={items} minItemWidth={385} hasFab={hasFab} getKey={getKey} renderItem={renderItem} />;
}
