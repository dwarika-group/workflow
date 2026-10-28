import { describe, it, expect, vi } from 'vitest';
import { scrollStripWithWheel } from 'features/chainlists/timeline/series/useFieldsScroll';

const strip = (scrollLeft: number, scrollWidth: number, clientWidth: number) => ({
    scrollLeft,
    scrollWidth,
    clientWidth,
});
const wheel = (deltaY: number, deltaX = 0) => ({
    deltaX,
    deltaY,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
});

describe('scrollStripWithWheel', () => {
    it('turns a vertical wheel into horizontal scroll and keeps the event from reaching the list', () => {
        const el = strip(0, 900, 400);
        const event = wheel(120);

        expect(scrollStripWithWheel(el, event)).toBe(true);
        expect(el.scrollLeft).toBe(120);
        expect(event.preventDefault).toHaveBeenCalled();
        expect(event.stopPropagation).toHaveBeenCalled();
    });

    it('scrolls back on a negative wheel and never goes past either end', () => {
        const el = strip(50, 900, 400);
        scrollStripWithWheel(el, wheel(-120));
        expect(el.scrollLeft).toBe(0);
        scrollStripWithWheel(el, wheel(10_000));
        expect(el.scrollLeft).toBe(500);
    });

    it('leaves the wheel to the list when the strip has nothing to scroll', () => {
        const el = strip(0, 400, 400);
        const event = wheel(120);

        expect(scrollStripWithWheel(el, event)).toBe(false);
        expect(el.scrollLeft).toBe(0);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(event.stopPropagation).not.toHaveBeenCalled();
    });

    it('ignores a gesture that is mostly horizontal, which the browser already scrolls natively', () => {
        const el = strip(0, 900, 400);
        const event = wheel(5, 80);

        expect(scrollStripWithWheel(el, event)).toBe(false);
        expect(event.preventDefault).not.toHaveBeenCalled();
    });

    it('ignores a wheel with no vertical movement', () => {
        expect(scrollStripWithWheel(strip(0, 900, 400), wheel(0))).toBe(false);
    });
});
