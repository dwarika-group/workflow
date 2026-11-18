import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTimelineDrawerFocus } from 'features/chainlists/layout/Main/timelineDrawerFocus';

const drawer = (open: boolean) => ({
    isOpen: open,
    version: 0,
    stored: String(open),
    setAutomatically: vi.fn(),
    getInteractionVersion() {
        return this.version;
    },
});
let main: ReturnType<typeof drawer>;
let note: ReturnType<typeof drawer>;
let focus: { enter: () => void; leave: () => void; reset: () => void };

beforeEach(() => {
    main = drawer(true);
    note = drawer(false);
    for (const item of [main, note]) {
        item.setAutomatically.mockImplementation((open: boolean) => {
            item.isOpen = open;
            item.stored = String(open);
        });
    }
    const policy = createTimelineDrawerFocus();
    focus = {
        enter: () => policy.enter([main, note]),
        leave: () => policy.leave([main, note]),
        reset: policy.reset,
    };
});

describe('timeline drawer preferences', () => {
    it.each([
        [true, true],
        [true, false],
        [false, true],
        [false, false],
    ])('restores the exact previous state (main %s, note %s) and its stored values', (mainOpen, noteOpen) => {
        main.isOpen = mainOpen;
        note.isOpen = noteOpen;
        focus.enter();
        expect([main.isOpen, note.isOpen]).toEqual([false, false]);
        expect([main.stored, note.stored]).toEqual(['false', 'false']);
        focus.leave();
        expect([main.isOpen, note.isOpen]).toEqual([mainOpen, noteOpen]);
        expect([main.stored, note.stored]).toEqual([String(mainOpen), String(noteOpen)]);
    });

    it('preserves the original preference across populated timeline switches and repeated clicks', () => {
        focus.enter();
        focus.enter();
        focus.enter();
        focus.leave();
        expect([main.isOpen, note.isOpen]).toEqual([true, false]);
    });

    it.each(['main', 'note'])('does not restore either drawer after %s was manually touched', (target) => {
        focus.enter();
        const touched = target === 'main' ? main : note;
        // Opening and closing again still counts as a manual override.
        touched.version += 2;
        focus.leave();
        expect([main.isOpen, note.isOpen]).toEqual([false, false]);
    });

    it('starts a fresh preference snapshot after leaving a timeline', () => {
        focus.enter();
        focus.leave();
        main.isOpen = false;
        note.isOpen = true;
        focus.enter();
        focus.leave();
        expect([main.isOpen, note.isOpen]).toEqual([false, true]);
    });

    it('discards saved states on a session or screen change', () => {
        focus.enter();
        focus.reset();
        focus.leave();
        expect([main.isOpen, note.isOpen]).toEqual([false, false]);
    });
});
