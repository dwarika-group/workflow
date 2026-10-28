import { forwardRef, useCallback, useMemo, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Box } from '@mui/material';
import { useIsCompactScreen } from 'hooks/useResponsive';
import { VirtuosoGrid } from 'react-virtuoso';
import { APP_SPACING } from 'config/theme';
import type { VirtualizedGridProps } from 'providers/LayoutProvider/LayoutProvider.types';
import { computeFabVisible, fabScrollSignal, useListBottomClearance } from './PageLayout/PageLayout.viewmodel';
import { SPACING_UNIT_PX, getEffectiveMinItemWidth } from './grid.model';

function GridHeader({ context }: { context?: { header?: ReactNode } }) {
    return <>{context?.header}</>;
}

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
    const mt = px;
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

    const List = useMemo(() => {
        const GridList = forwardRef<HTMLDivElement, { style?: CSSProperties; children?: ReactNode }>(
            ({ style, children, ...rest }, ref) => {
                const basePb = typeof style?.paddingBottom === 'number' ? style.paddingBottom : 0;
                return (
                    <Box
                        ref={ref}
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(auto-fill, minmax(min(${effectiveMinItemWidth}px, 100%), 1fr))`,
                            alignItems: 'stretch',
                            gap: { xs: APP_SPACING.xs, sm: gap },
                            px: { xs: APP_SPACING.xs, sm: px },
                            mt: { xs: APP_SPACING.xs, sm: mt },
                        }}
                        style={{ ...style, paddingBottom: basePb + mbPx }}
                        {...rest}
                    >
                        {children}
                    </Box>
                );
            },
        );
        GridList.displayName = 'VirtualizedGridList';
        return GridList;
    }, [effectiveMinItemWidth, gap, px, mt, mbPx]);

    return (
        <VirtuosoGrid
            style={{ height: '100%' }}
            data={items}
            endReached={handleEndReached}
            scrollerRef={scrollerRef}
            computeItemKey={(index, item) => (getKey ? getKey(item, index) : index)}
            context={{ header }}
            components={header ? { List, Header: GridHeader } : { List }}
            itemContent={(index, item) => renderItem(item, index)}
        />
    );
}
