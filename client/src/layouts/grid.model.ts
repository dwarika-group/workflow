export const SPACING_UNIT_PX = 8;
export function getResponsiveGridColumns(minItemWidth: number, mode: 'auto-fill' | 'auto-fit' = 'auto-fill') {
    return {
        xs: 'minmax(0, 1fr)',
        sm: `repeat(${mode}, minmax(min(${minItemWidth}px, 100%), 1fr))`,
    };
}

export type MasonryKey = string | number;

export interface MasonryEntry<T> {
    item: T;
    index: number;
}

export interface MasonryDeal<T> {
    columns: MasonryEntry<T>[][];
    placement: Map<MasonryKey, number>;
}

const MAX_COLUMN_SKEW = 3;
const SHORT_LIST_PER_COLUMN = 4;

export function getMasonryColumnCount(width: number, gapPx: number, minItemWidth: number, isCompact = false): number {
    if (isCompact) return 1;
    return Math.max(1, Math.floor((width + gapPx) / (minItemWidth + gapPx)) || 1);
}

export function dealMasonryColumns<T>(
    items: readonly T[],
    columnCount: number,
    getKey: (item: T, index: number) => MasonryKey,
    previous?: ReadonlyMap<MasonryKey, number>,
): MasonryDeal<T> {
    const keys = items.map((item, index) => getKey(item, index));
    const columnOf = keys.map((key) => {
        const column = previous?.get(key);
        return column !== undefined && column < columnCount ? column : -1;
    });

    const lengths = new Array<number>(columnCount).fill(0);
    columnOf.forEach((column) => {
        if (column >= 0) lengths[column]!++;
    });
    columnOf.forEach((column, index) => {
        if (column >= 0) return;
        const shortest = lengths.indexOf(Math.min(...lengths));
        columnOf[index] = shortest;
        lengths[shortest]!++;
    });

    const maxSkew = items.length < SHORT_LIST_PER_COLUMN * columnCount ? 1 : MAX_COLUMN_SKEW;
    if (previous?.size && Math.max(...lengths) - Math.min(...lengths) > maxSkew) {
        return dealMasonryColumns(items, columnCount, getKey);
    }

    const columns: MasonryEntry<T>[][] = Array.from({ length: columnCount }, () => []);
    const placement = new Map<MasonryKey, number>();
    items.forEach((item, index) => {
        columns[columnOf[index]!]!.push({ item, index });
        placement.set(keys[index]!, columnOf[index]!);
    });
    return { columns, placement };
}

export function isSameMasonryPlacement(
    a: ReadonlyMap<MasonryKey, number>,
    b: ReadonlyMap<MasonryKey, number>,
): boolean {
    if (a.size !== b.size) return false;
    for (const [key, column] of b) if (a.get(key) !== column) return false;
    return true;
}
