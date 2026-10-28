import { describe, expect, it } from 'vitest';
import { closeTimelineTab } from 'features/chainlists/layout/Main/ChainlistsLayout.model';

describe('closeTimelineTab', () => {
    it('falls back to the previous timeline when a middle one is closed', () => {
        expect(closeTimelineTab([0, 1, 2], 1)).toEqual({ slotOrder: [0, 2], position: 0 });
    });

    it('falls back to the previous timeline when the last opened one is closed', () => {
        expect(closeTimelineTab([0, 1, 2], 2)).toEqual({ slotOrder: [0, 1], position: 1 });
    });

    it('prefers the previous opened timeline over the empty tab after it', () => {
        expect(closeTimelineTab([0, 1, 2], 1)).toEqual({ slotOrder: [0, 2], position: 0 });
        expect(closeTimelineTab([4, 7, 5], 1).position).toBe(0);
    });

    it('moves on to the next timeline when the first one is closed', () => {
        expect(closeTimelineTab([0, 1, 2], 0)).toEqual({ slotOrder: [1, 2], position: 0 });
    });

    it('keeps the default empty tab when the only timeline is closed', () => {
        expect(closeTimelineTab([0], 0)).toEqual({ slotOrder: [0], position: 0 });
    });

    it('lands on the empty tab only when nothing else is open', () => {
        expect(closeTimelineTab([0, 1], 0)).toEqual({ slotOrder: [1], position: 0 });
    });

    it('never changes the order of the tabs that stay, and does not touch the input', () => {
        const order = [3, 0, 2, 1];
        const result = closeTimelineTab(order, 2);
        expect(result.slotOrder).toEqual([3, 0, 1]);
        expect(order).toEqual([3, 0, 2, 1]);
    });
});
