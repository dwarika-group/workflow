import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTimelineTabState } from './TimelineView.cache';
import { SCROLL_THRESHOLD, EXPAND_CONFIRM_DELAY, canSafelyExpand } from './TimelineView.model';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

export function useTimelineScrollSync(
    selectedProject: ChainlistProjectData | null,
    selectedBlueprintId: string | null,
) {
    const { scrollX, autoCollapse, persistScrollX, setAutoCollapse } = useTimelineTabState(
        selectedProject?.id ?? null,
        selectedProject?.blueprint.id ?? null,
        selectedBlueprintId,
    );

    const rowsElRef = useRef<HTMLElement | null>(null);
    const rowStartElRef = useRef<HTMLElement | null>(null);
    const headerScrollRef = useRef<HTMLDivElement>(null);
    const tickingRef = useRef(false);
    const lastScrollLeftRef = useRef(0);
    const collapsedRef = useRef(false);
    const expandTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scrollSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [isScrolledHorizontally, setIsScrolledHorizontally] = useState(false);

    const latestRef = useRef({ autoCollapse, selectedBlueprintId, persistScrollX });
    latestRef.current = { autoCollapse, selectedBlueprintId, persistScrollX };

    useEffect(
        () => () => {
            if (expandTimeoutRef.current) clearTimeout(expandTimeoutRef.current);
            if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
        },
        [],
    );

    useLayoutEffect(() => {
        if (!selectedProject || !selectedBlueprintId) return;
        const rowsEl = rowsElRef.current;
        if (!rowsEl) return;
        rowsEl.scrollLeft = scrollX;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedProject?.id, selectedBlueprintId, scrollX]);

    useLayoutEffect(() => {
        if (!selectedProject || !selectedBlueprintId) return;
        const rowsEl = rowsElRef.current;
        if (!rowsEl) return;

        if (!autoCollapse) {
            collapsedRef.current = false;
            setIsScrolledHorizontally(false);
            return;
        }
        const shouldCollapse =
            rowsEl.scrollLeft > SCROLL_THRESHOLD && rowsEl.scrollWidth > rowsEl.clientWidth + SCROLL_THRESHOLD;
        collapsedRef.current = shouldCollapse;
        setIsScrolledHorizontally(shouldCollapse);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedProject?.id, selectedBlueprintId, autoCollapse]);

    const withTick = (fn: () => void) => () => {
        if (tickingRef.current) return;
        tickingRef.current = true;
        requestAnimationFrame(() => {
            fn();
            tickingRef.current = false;
        });
    };

    const setCollapsed = (value: boolean) => {
        if (collapsedRef.current === value) return;
        collapsedRef.current = value;
        setIsScrolledHorizontally(value);
    };

    const updateScrolledState = (el: HTMLElement) => {
        const movingForward = el.scrollLeft > lastScrollLeftRef.current;
        lastScrollLeftRef.current = el.scrollLeft;

        if (expandTimeoutRef.current) {
            clearTimeout(expandTimeoutRef.current);
            expandTimeoutRef.current = null;
        }

        if (!latestRef.current.autoCollapse) return;

        const hasRealScroll = el.scrollLeft > SCROLL_THRESHOLD;
        const overflowsNow = el.scrollWidth > el.clientWidth + SCROLL_THRESHOLD;

        if (!collapsedRef.current) {
            if (hasRealScroll && overflowsNow) setCollapsed(true);
            return;
        }

        if (hasRealScroll || movingForward) {
            setCollapsed(true);
            return;
        }

        expandTimeoutRef.current = setTimeout(() => {
            expandTimeoutRef.current = null;
            if (canSafelyExpand(el)) setCollapsed(false);
        }, EXPAND_CONFIRM_DELAY);
    };

    const handleHeaderScroll = withTick(() => {
        const headerEl = headerScrollRef.current;
        const rowsEl = rowsElRef.current;
        if (!headerEl || !rowsEl) return;
        if (rowsEl.scrollLeft !== headerEl.scrollLeft) rowsEl.scrollLeft = headerEl.scrollLeft;
        updateScrolledState(headerEl);
    });

    const handleRowStartScroll = () => {
        const startEl = rowStartElRef.current;
        const rowsEl = rowsElRef.current;
        if (!startEl || !rowsEl) return;
        if (rowsEl.scrollTop !== startEl.scrollTop) rowsEl.scrollTop = startEl.scrollTop;
    };

    const handleRowsScrollState = withTick(() => {
        const rowsEl = rowsElRef.current;
        const headerEl = headerScrollRef.current;
        if (!rowsEl) return;
        if (headerEl && headerEl.scrollLeft !== rowsEl.scrollLeft) headerEl.scrollLeft = rowsEl.scrollLeft;
        updateScrolledState(rowsEl);

        const blueprintId = latestRef.current.selectedBlueprintId;
        if (blueprintId) {
            const scrollLeft = rowsEl.scrollLeft;
            if (scrollSaveTimerRef.current) clearTimeout(scrollSaveTimerRef.current);
            scrollSaveTimerRef.current = setTimeout(() => {
                latestRef.current.persistScrollX(scrollLeft);
            }, 200);
        }
    });

    const handleRowsScroll = () => {
        const rowsEl = rowsElRef.current;
        const startEl = rowStartElRef.current;
        if (rowsEl && startEl && startEl.scrollTop !== rowsEl.scrollTop) startEl.scrollTop = rowsEl.scrollTop;
        handleRowsScrollState();
    };

    const attachVerticalWheel = (el: HTMLElement) => (e: WheelEvent) => {
        if (e.deltaY === 0 || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
        e.preventDefault();
        el.scrollTop += e.deltaY;
    };

    const rowStartCleanupRef = useRef<(() => void) | null>(null);
    const rowStartScrollerRef = useCallback((ref: HTMLElement | Window | null) => {
        rowStartCleanupRef.current?.();
        rowStartCleanupRef.current = null;
        const el = ref instanceof HTMLElement ? ref : null;
        rowStartElRef.current = el;
        if (!el) return;
        const onScroll = () => handleRowStartScroll();
        const onWheel = attachVerticalWheel(el);
        el.addEventListener('scroll', onScroll, { passive: true });
        el.addEventListener('wheel', onWheel, { passive: false });
        rowStartCleanupRef.current = () => {
            el.removeEventListener('scroll', onScroll);
            el.removeEventListener('wheel', onWheel);
        };
    }, []);

    const rowsCleanupRef = useRef<(() => void) | null>(null);
    const rowsScrollerRef = useCallback((ref: HTMLElement | Window | null) => {
        rowsCleanupRef.current?.();
        rowsCleanupRef.current = null;
        const el = ref instanceof HTMLElement ? ref : null;
        rowsElRef.current = el;
        if (!el) return;
        const onScroll = () => handleRowsScroll();
        const onWheel = attachVerticalWheel(el);
        el.addEventListener('scroll', onScroll, { passive: true });
        el.addEventListener('wheel', onWheel, { passive: false });
        rowsCleanupRef.current = () => {
            el.removeEventListener('scroll', onScroll);
            el.removeEventListener('wheel', onWheel);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return {
        headerScrollRef,
        handleHeaderScroll,
        rowStartScrollerRef,
        rowsScrollerRef,
        isScrolledHorizontally,
        autoCollapse,
        setAutoCollapse,
    };
}
