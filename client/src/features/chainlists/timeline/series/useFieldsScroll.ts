import { useCallback, useLayoutEffect, useRef } from 'react';
import { timelineDragScrollSx, useTimelineDragScroll } from './useTimelineDragScroll';

export const fieldsDragScrollSx = {
    cursor: 'default',
    '&[data-fields-scrollable="true"]': timelineDragScrollSx,
} as const;

interface ScrollableStrip {
    scrollLeft: number;
    readonly scrollWidth: number;
    readonly clientWidth: number;
}

const horizontalScrollDistance = (strip: ScrollableStrip) => strip.scrollWidth - strip.clientWidth;

export function scrollStripWithWheel(
    strip: ScrollableStrip,
    event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'preventDefault' | 'stopPropagation'>,
): boolean {
    if (event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return false;
    const maxScrollLeft = horizontalScrollDistance(strip);
    if (maxScrollLeft <= 0) return false;
    event.preventDefault();
    event.stopPropagation();
    strip.scrollLeft = Math.min(Math.max(strip.scrollLeft + event.deltaY, 0), maxScrollLeft);
    return true;
}

export function useFieldsScroll() {
    const dragScroll = useTimelineDragScroll('x');
    const refreshRef = useRef<(() => void) | null>(null);
    const detachRef = useRef<(() => void) | null>(null);

    const fieldsScrollRef = useCallback((strip: HTMLDivElement | null) => {
        detachRef.current?.();
        detachRef.current = null;
        refreshRef.current = null;
        if (!strip) return;

        let content: Element | null = null;
        const refresh = () => {
            const nextContent = strip.firstElementChild;
            if (nextContent !== content) {
                if (content) observer.unobserve(content);
                if (nextContent) observer.observe(nextContent);
                content = nextContent;
            }
            strip.setAttribute('data-fields-scrollable', String(horizontalScrollDistance(strip) > 0));
        };
        const observer = new ResizeObserver(refresh);
        observer.observe(strip);
        refreshRef.current = refresh;
        refresh();
        const handleWheel = (event: WheelEvent) => {
            scrollStripWithWheel(strip, event);
        };
        strip.addEventListener('wheel', handleWheel, { passive: false });
        detachRef.current = () => {
            observer.disconnect();
            strip.removeEventListener('wheel', handleWheel);
        };
    }, []);

    useLayoutEffect(() => refreshRef.current?.());

    return { fieldsScrollProps: { ref: fieldsScrollRef, ...dragScroll } };
}
