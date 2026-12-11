import { describe, expect, it } from 'vitest';
import {
    closeTimelineTab,
    dropTimelineTab,
    removeTimelineSlots,
    timelineSlotsWithPicker,
} from 'features/chainlists/layout/Main/ChainlistsLayout.model';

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

    it('returns to Workspace when the only timeline is closed', () => {
        expect(closeTimelineTab([0], 0)).toEqual({ slotOrder: [], position: -1 });
    });

    it('selects the next project after closing the first of two timelines', () => {
        expect(closeTimelineTab([0, 1], 0)).toEqual({ slotOrder: [1], position: 0 });
    });

    it('never changes the order of the tabs that stay, and does not touch the input', () => {
        const order = [3, 0, 2, 1];
        const result = closeTimelineTab(order, 2);
        expect(result.slotOrder).toEqual([3, 0, 1]);
        expect(order).toEqual([3, 0, 2, 1]);
    });
});

describe('dropTimelineTab', () => {
    it('lands where closing would when the dropped tab is the one being viewed', () => {
        expect(dropTimelineTab([0, 1, 2], 1, 1)).toEqual(closeTimelineTab([0, 1, 2], 1));
        expect(dropTimelineTab([0, 1, 2], 0, 0)).toEqual(closeTimelineTab([0, 1, 2], 0));
    });

    it('keeps showing the same timeline when a tab before it is dropped', () => {
        expect(dropTimelineTab([0, 1, 2], 0, 2)).toEqual({ slotOrder: [1, 2], position: 1 });
    });

    it('keeps showing the same timeline when a tab after it is dropped', () => {
        expect(dropTimelineTab([0, 1, 2], 2, 0)).toEqual({ slotOrder: [0, 1], position: 0 });
    });

    it('leaves the Workspace tab alone', () => {
        expect(dropTimelineTab([0, 1, 2], 1, -1)).toEqual({ slotOrder: [0, 2], position: -1 });
    });

    it('drops the last unavailable project and ignores nonexistent slots', () => {
        expect(dropTimelineTab([0], 0, 0)).toEqual({ slotOrder: [], position: -1 });
        expect(dropTimelineTab([0, 1], 5, 0)).toEqual({ slotOrder: [0, 1], position: 0 });
        expect(dropTimelineTab([0, 1], -1, 1)).toEqual({ slotOrder: [0, 1], position: 1 });
    });
});

describe('removing unavailable timelines together', () => {
    it('preserves the active project as its position changes', () => {
        expect(removeTimelineSlots([2, 0, 1], new Set([2, 0]), 2)).toEqual({ slotOrder: [1], position: 0 });
    });

    it('selects the nearest remaining previous project, or Workspace if none remain', () => {
        expect(removeTimelineSlots([2, 0, 1], new Set([0, 1]), 2)).toEqual({ slotOrder: [2], position: 0 });
        expect(removeTimelineSlots([2, 0], new Set([2, 0]), 0)).toEqual({ slotOrder: [], position: -1 });
    });
});

describe('the spare Timeline tab', () => {
    it('shows exactly one picker when all tabs are empty', () => {
        expect(timelineSlotsWithPicker([0, 1, 2], new Set(), 3)).toEqual([0]);
        expect(timelineSlotsWithPicker([0, 1, 2], new Set(), 3, 1)).toEqual([1]);
    });

    it('fills the gap after a middle project closes and puts the picker last', () => {
        expect(timelineSlotsWithPicker([0, 2], new Set([0, 2]), 3)).toEqual([0, 2, 1]);
    });

    it('appends a picker after selecting a project, up to the tab limit', () => {
        expect(timelineSlotsWithPicker([0], new Set([0]), 3)).toEqual([0, 1]);
        expect(timelineSlotsWithPicker([0, 1], new Set([0, 1]), 3)).toEqual([0, 1, 2]);
        expect(timelineSlotsWithPicker([0, 1, 2], new Set([0, 1, 2]), 3)).toEqual([0, 1, 2]);
    });
});
