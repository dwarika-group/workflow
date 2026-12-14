import { useCallback, useEffect, useRef, useState } from 'react';
import { useIsDesktop } from 'hooks/useResponsive';
import { busySignal, useToastCount } from 'services/apiClient';
import { toastClearance } from 'providers/ToastProvider/ToastStack.model';
import {
    BOTTOM_NAV_HEIGHT,
    BOTTOM_NAV_PADDING_MOBILE,
    MOBILE_TOAST_HEIGHT,
    FAB_GAP,
    FAB_GAP_MOBILE,
    FAB_HEIGHT_PX,
} from 'providers/LayoutProvider/LayoutProvider.model';

export function useFabBottom(hasNav: boolean, bottomOverride?: number): number {
    const isMobile = !useIsDesktop();
    const toastCount = useToastCount();
    const fabGap = isMobile ? FAB_GAP_MOBILE : FAB_GAP;
    const navHeight = hasNav ? BOTTOM_NAV_HEIGHT + (isMobile ? BOTTOM_NAV_PADDING_MOBILE : 0) : 0;
    const baseBottom = bottomOverride ?? navHeight + fabGap;

    if (!isMobile || toastCount === 0) return baseBottom;

    const toastStackHeight = toastClearance(toastCount, MOBILE_TOAST_HEIGHT);
    return baseBottom + toastStackHeight;
}

export function useListBottomClearance(hasFab: boolean): number {
    const isMobile = !useIsDesktop();
    const toastCount = useToastCount();
    const fabGap = isMobile ? FAB_GAP_MOBILE : FAB_GAP;

    if (!hasFab) return 0;

    let clearance = fabGap + FAB_HEIGHT_PX + fabGap;
    if (isMobile && toastCount > 0) {
        clearance += toastClearance(toastCount, MOBILE_TOAST_HEIGHT);
    }
    return clearance;
}

export function useLongPressHandlers() {
    const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
    const fired = useRef<Record<string, boolean>>({});

    const consumeLongPress = useCallback((key: string) => {
        if (!fired.current[key]) return false;
        delete fired.current[key];
        return true;
    }, []);

    const longPress = useCallback((key: string, onLongPress?: () => void) => {
        if (!onLongPress) return undefined;
        const cancel = () => {
            clearTimeout(timers.current[key]);
            delete timers.current[key];
        };
        const start = () => {
            timers.current[key] = setTimeout(() => {
                delete timers.current[key];
                fired.current[key] = true;
                onLongPress();
            }, 600);
        };
        return {
            onMouseDown: start,
            onMouseUp: cancel,
            onMouseLeave: cancel,
            onTouchStart: start,
            onTouchEnd: cancel,
            onTouchMove: cancel,
            onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
            sx: { userSelect: 'none', WebkitUserSelect: 'none' } as const,
        };
    }, []);

    return { longPress, consumeLongPress };
}

export function computeFabVisible(
    scrollTop: number,
    scrollHeight: number,
    clientHeight: number,
    previousScrollTop: number,
): boolean | null {
    if (scrollTop + clientHeight >= scrollHeight - 4) return true;
    if (scrollTop > previousScrollTop && scrollTop > 48) return false;
    if (scrollTop < previousScrollTop) return true;
    return null;
}

type FabVisibilityListener = (visible: boolean) => void;
const fabVisibilityListeners = new Set<FabVisibilityListener>();

export const fabScrollSignal = {
    report(visible: boolean) {
        fabVisibilityListeners.forEach((listener) => listener(visible));
    },
    subscribe(listener: FabVisibilityListener) {
        fabVisibilityListeners.add(listener);
        return () => {
            fabVisibilityListeners.delete(listener);
        };
    },
};

export function useFabScroll(resetKey: unknown) {
    const [visible, setVisible] = useState(true);
    const lastScrollTopRef = useRef(0);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVisible(true);
        lastScrollTopRef.current = 0;
    }, [resetKey]);

    useEffect(() => fabScrollSignal.subscribe(setVisible), []);

    const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        const next = computeFabVisible(scrollTop, scrollHeight, clientHeight, lastScrollTopRef.current);
        if (next !== null) setVisible(next);
        lastScrollTopRef.current = scrollTop;
    }, []);

    return { fabVisible: visible, handleScroll };
}

export function useInfiniteScroll(
    onLoadMore: (() => Promise<void> | void) | undefined,
    hasNextPage: boolean | undefined,
    disabled: boolean | undefined,
) {
    const sentinelRef = useRef<HTMLDivElement>(null);
    const fetchingRef = useRef(false);

    const handleLoadMore = useCallback(async () => {
        if (!onLoadMore || fetchingRef.current || !hasNextPage) return;
        fetchingRef.current = true;
        const release = busySignal.push();
        try {
            await onLoadMore();
        } finally {
            release();
            fetchingRef.current = false;
        }
    }, [onLoadMore, hasNextPage]);

    useEffect(() => {
        const sentinel = sentinelRef.current;
        if (!sentinel || !onLoadMore || disabled) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries[0].isIntersecting) void handleLoadMore();
            },
            { threshold: 0.1 },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [handleLoadMore, onLoadMore, disabled]);

    return sentinelRef;
}
