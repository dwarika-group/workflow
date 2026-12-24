import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

export function useFitScale(
    frameRef: RefObject<HTMLElement | null>,
    contentWidth: number,
    contentHeight?: number,
    gutter = 32,
): number {
    const [scale, setScale] = useState(1);

    useEffect(() => {
        const frame = frameRef.current;
        if (!frame || !contentWidth) return;
        const fit = () => {
            const byWidth = (frame.clientWidth - gutter) / contentWidth;
            const byHeight = contentHeight ? (frame.clientHeight - gutter) / contentHeight : Infinity;
            setScale(Math.max(0.1, Math.min(1, byWidth, byHeight)));
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(frame);
        return () => observer.disconnect();
    }, [frameRef, contentWidth, contentHeight, gutter]);

    return scale;
}
