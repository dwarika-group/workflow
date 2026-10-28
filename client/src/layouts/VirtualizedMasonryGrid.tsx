import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { Virtuoso } from 'react-virtuoso';
import { useIsCompactScreen } from 'hooks/useResponsive';
import { APP_SPACING } from 'config/theme';
import type { VirtualizedGridProps } from 'providers/LayoutProvider/LayoutProvider.types';
import { computeFabVisible, fabScrollSignal, useListBottomClearance } from './PageLayout/PageLayout.viewmodel';
import {
    SPACING_UNIT_PX,
    dealMasonryColumns,
    getEffectiveMinItemWidth,
    getMasonryColumnCount,
    isSameMasonryPlacement,
} from './grid.model';
import type { MasonryKey } from './grid.model';

interface Placement {
    columnCount: number;
    byKey: ReadonlyMap<MasonryKey, number>;
}

const NO_PLACEMENT: Placement = { columnCount: 0, byKey: new Map() };

export function VirtualizedMasonryGrid<T>({
    items,
    minItemWidth,
    gap = APP_SPACING.sm,
    px = APP_SPACING.sm,
    hasFab,
    renderItem,
    getKey,
    hasNextPage,
    onLoadMore,
}: VirtualizedGridProps<T>) {
    const fetchingRef = useRef(false);
    const isMobile = useIsCompactScreen();
    const gapPx = (isMobile ? APP_SPACING.xs : gap) * SPACING_UNIT_PX;
    const fabClearancePx = useListBottomClearance(!!hasFab);
    const bottomInsetPx = hasFab ? fabClearancePx : (isMobile ? APP_SPACING.xs : px) * SPACING_UNIT_PX;
    const effectiveMinItemWidth = getEffectiveMinItemWidth(minItemWidth, isMobile);

    const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const [rowWidth, setRowWidth] = useState(0);
    const [placement, setPlacement] = useState(NO_PLACEMENT);

    useEffect(() => {
        if (!scroller) return;
        let lastScrollTop = 0;
        const onScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = scroller;
            const next = computeFabVisible(scrollTop, scrollHeight, clientHeight, lastScrollTop);
            if (next !== null) fabScrollSignal.report(next);
            lastScrollTop = scrollTop;
        };
        scroller.addEventListener('scroll', onScroll, { passive: true });
        return () => scroller.removeEventListener('scroll', onScroll);
    }, [scroller]);

    useLayoutEffect(() => {
        const row = rowRef.current;
        if (!row) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry && entry.contentRect.width > 0) setRowWidth(entry.contentRect.width);
        });
        observer.observe(row);
        return () => observer.disconnect();
    }, []);

    const columnCount = getMasonryColumnCount(rowWidth, gapPx, effectiveMinItemWidth);
    const keyOf = (item: T, index: number): MasonryKey => (getKey ? getKey(item, index) : index);
    const deal = dealMasonryColumns(
        items,
        columnCount,
        keyOf,
        placement.columnCount === columnCount ? placement.byKey : undefined,
    );
    if (placement.columnCount !== columnCount || !isSameMasonryPlacement(placement.byKey, deal.placement)) {
        setPlacement({ columnCount, byKey: deal.placement });
    }

    const handleEndReached = () => {
        if (!onLoadMore || !hasNextPage || fetchingRef.current) return;
        fetchingRef.current = true;
        Promise.resolve(onLoadMore()).finally(() => {
            fetchingRef.current = false;
        });
    };

    const cardGap = { xs: APP_SPACING.xs, sm: gap };

    return (
        <Box ref={setScroller} sx={{ height: '100%', overflowY: 'auto', overflowX: 'hidden' }}>
            <Box
                sx={{
                    px: { xs: APP_SPACING.xs, sm: px },
                    pt: { xs: APP_SPACING.xs, sm: px },
                    pb: `${Math.max(0, bottomInsetPx - gapPx)}px`,
                }}
            >
                <Box ref={rowRef} sx={{ display: 'flex', alignItems: 'flex-start', gap: cardGap }}>
                    {scroller &&
                        rowWidth > 0 &&
                        deal.columns.map((column, columnIndex) => (
                            <Box key={`${columnCount}:${columnIndex}`} sx={{ flex: 1, minWidth: 0 }}>
                                {column.length > 0 && (
                                    <Virtuoso
                                        customScrollParent={scroller}
                                        data={column}
                                        endReached={handleEndReached}
                                        computeItemKey={(_, entry) => keyOf(entry.item, entry.index)}
                                        itemContent={(_, entry) => (
                                            <Box sx={{ pb: cardGap }}>{renderItem(entry.item, entry.index)}</Box>
                                        )}
                                    />
                                )}
                            </Box>
                        ))}
                </Box>
            </Box>
        </Box>
    );
}
