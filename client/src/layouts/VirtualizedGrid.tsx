import { forwardRef, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useIsCompactScreen } from 'hooks/useResponsive';
import { VirtuosoGrid } from 'react-virtuoso';
import type { GridListProps } from 'react-virtuoso';
import { APP_SPACING } from 'config/theme';
import type { VirtualizedGridProps } from 'providers/LayoutProvider/LayoutProvider.types';
import { computeFabVisible, fabScrollSignal, useListBottomClearance } from './PageLayout/PageLayout.viewmodel';
import { SPACING_UNIT_PX, getEffectiveMinItemWidth } from './grid.model';

interface GridContext {
    header?: ReactNode;
    minItemWidth: number;
    gap: number;
    padding: number;
    bottomInset: number;
}

function GridHeader({ context }: { context?: GridContext }) {
    return <>{context?.header}</>;
}

const GridList = forwardRef<HTMLDivElement, GridListProps & { context: GridContext }>(function GridList(
    { context: { minItemWidth, gap, padding, bottomInset }, style, children, ...rest },
    ref,
) {
    const basePb = typeof style?.paddingBottom === 'number' ? style.paddingBottom : 0;
    return (
        <Box
            ref={ref}
            sx={{
                display: 'grid',
                gridTemplateColumns: `repeat(auto-fill, minmax(min(${minItemWidth}px, 100%), 1fr))`,
                alignItems: 'stretch',
                gap: { xs: APP_SPACING.xs, sm: gap },
                px: { xs: APP_SPACING.xs, sm: padding },
                mt: { xs: APP_SPACING.xs, sm: padding },
            }}
            style={{ ...style, paddingBottom: basePb + bottomInset }}
            {...rest}
        >
            {children}
        </Box>
    );
});

export function VirtualizedGrid<T>({
    items,
    minItemWidth,
    gap = APP_SPACING.sm,
    px = APP_SPACING.sm,
    hasFab,
    header,
    renderItem,
    getKey,
    hasNextPage,
    onLoadMore,
}: VirtualizedGridProps<T>) {
    const fetchingRef = useRef(false);
    const isMobile = useIsCompactScreen();
    const fabClearancePx = useListBottomClearance(!!hasFab);
    const mbPx = hasFab ? fabClearancePx : (isMobile ? APP_SPACING.xs : px) * SPACING_UNIT_PX;
    const effectiveMinItemWidth = getEffectiveMinItemWidth(minItemWidth, isMobile);

    const handleEndReached = () => {
        if (!onLoadMore || !hasNextPage || fetchingRef.current) return;
        fetchingRef.current = true;
        Promise.resolve(onLoadMore()).finally(() => {
            fetchingRef.current = false;
        });
    };

    const lastScrollTopRef = useRef(0);
    const scrollerCleanupRef = useRef<(() => void) | null>(null);

    const scrollerRef = useCallback((el: HTMLElement | null) => {
        scrollerCleanupRef.current?.();
        scrollerCleanupRef.current = null;
        if (!el) return;
        const onScroll = () => {
            const { scrollTop, scrollHeight, clientHeight } = el;
            const next = computeFabVisible(scrollTop, scrollHeight, clientHeight, lastScrollTopRef.current);
            if (next !== null) fabScrollSignal.report(next);
            lastScrollTopRef.current = scrollTop;
        };
        el.addEventListener('scroll', onScroll, { passive: true });
        scrollerCleanupRef.current = () => el.removeEventListener('scroll', onScroll);
    }, []);

    return (
        <VirtuosoGrid
            style={{ height: '100%' }}
            data={items}
            endReached={handleEndReached}
            scrollerRef={scrollerRef}
            computeItemKey={(index, item) => (getKey ? getKey(item, index) : index)}
            context={{ header, gap, padding: px, minItemWidth: effectiveMinItemWidth, bottomInset: mbPx }}
            components={header ? { List: GridList, Header: GridHeader } : { List: GridList }}
            itemContent={(index, item) => renderItem(item, index)}
        />
    );
}
