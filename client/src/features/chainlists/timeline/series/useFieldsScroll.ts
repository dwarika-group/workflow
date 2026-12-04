import { useCallback, useRef } from 'react';
import { useTimelineDragScroll } from './useTimelineDragScroll';

export { timelineDragScrollSx as fieldsDragScrollSx } from './useTimelineDragScroll';

interface ScrollableStrip {
    scrollLeft: number;
    readonly scrollWidth: number;
    readonly clientWidth: number;
}

export function scrollStripWithWheel(
    strip: ScrollableStrip,
    event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'preventDefault' | 'stopPropagation'>,
): boolean {
    if (event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return false;
    const maxScrollLeft = strip.scrollWidth - strip.clientWidth;
    if (maxScrollLeft <= 0) return false;
    event.preventDefault();
    event.stopPropagation();
    strip.scrollLeft = Math.min(Math.max(strip.scrollLeft + event.deltaY, 0), maxScrollLeft);
    return true;
}

export function useFieldsScroll() {
    const dragScroll = useTimelineDragScroll('x');
    const detachRef = useRef<(() => void) | null>(null);

    const fieldsScrollRef = useCallback((strip: HTMLDivElement | null) => {
        detachRef.current?.();
        detachRef.current = null;
        if (!strip) return;
        const handleWheel = (event: WheelEvent) => {
            scrollStripWithWheel(strip, event);
        };
        strip.addEventListener('wheel', handleWheel, { passive: false });
        detachRef.current = () => strip.removeEventListener('wheel', handleWheel);
    }, []);

    return { fieldsScrollProps: { ref: fieldsScrollRef, ...dragScroll } };
}
