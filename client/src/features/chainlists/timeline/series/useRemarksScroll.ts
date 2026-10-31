import { useCallback, useRef } from 'react';

interface ScrollableBox {
    readonly scrollHeight: number;
    readonly clientHeight: number;
}

export function claimVerticalWheel(
    box: ScrollableBox | null,
    event: Pick<WheelEvent, 'deltaX' | 'deltaY' | 'stopPropagation'>,
): boolean {
    if (!box || event.deltaY === 0 || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return false;
    if (box.scrollHeight <= box.clientHeight) return false;
    event.stopPropagation();
    return true;
}

export function useRemarksScroll() {
    const detachRef = useRef<(() => void) | null>(null);

    const remarksScrollRef = useCallback((holder: HTMLDivElement | null) => {
        detachRef.current?.();
        detachRef.current = null;
        if (!holder) return;
        const handleWheel = (event: WheelEvent) => {
            claimVerticalWheel(holder.firstElementChild, event);
        };
        holder.addEventListener('wheel', handleWheel, { passive: true });
        detachRef.current = () => holder.removeEventListener('wheel', handleWheel);
    }, []);

    return { remarksScrollRef };
}
