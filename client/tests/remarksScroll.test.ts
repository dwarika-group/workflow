import { describe, it, expect, vi } from 'vitest';
import { claimVerticalWheel } from 'features/chainlists/timeline/series/useRemarksScroll';

const box = (scrollHeight: number, clientHeight: number) => ({ scrollHeight, clientHeight });
const wheel = (deltaY: number, deltaX = 0) => ({ deltaX, deltaY, stopPropagation: vi.fn() });

describe('claimVerticalWheel', () => {
    it('keeps a vertical wheel inside remarks that have more text than fits', () => {
        const event = wheel(120);

        expect(claimVerticalWheel(box(140, 56), event)).toBe(true);
        expect(event.stopPropagation).toHaveBeenCalled();
    });

    it('claims the wheel in both directions', () => {
        const event = wheel(-120);

        expect(claimVerticalWheel(box(140, 56), event)).toBe(true);
        expect(event.stopPropagation).toHaveBeenCalled();
    });

    it('leaves the wheel to the timeline when the remarks fit', () => {
        const event = wheel(120);

        expect(claimVerticalWheel(box(56, 56), event)).toBe(false);
        expect(event.stopPropagation).not.toHaveBeenCalled();
    });

    it('leaves a mostly horizontal gesture to the timeline', () => {
        const event = wheel(10, 80);

        expect(claimVerticalWheel(box(140, 56), event)).toBe(false);
        expect(event.stopPropagation).not.toHaveBeenCalled();
    });

    it('does nothing without a delta or a box', () => {
        const flat = wheel(0);
        const orphan = wheel(120);

        expect(claimVerticalWheel(box(140, 56), flat)).toBe(false);
        expect(claimVerticalWheel(null, orphan)).toBe(false);
        expect(flat.stopPropagation).not.toHaveBeenCalled();
        expect(orphan.stopPropagation).not.toHaveBeenCalled();
    });
});
