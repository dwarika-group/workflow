import { describe, expect, it } from 'vitest';
import { appendToast, removeToast } from 'providers/ToastProvider/ToastProvider.model';
import type { InternalItem } from 'providers/ToastProvider/ToastProvider.types';
import { toastClearance } from 'providers/ToastProvider/ToastStack.model';

const toast = (key: string): InternalItem => ({ key, message: key, undo: true, onCommit: () => {} });
const enqueue = (queue: InternalItem[], key: string) => appendToast(queue, toast(key), 100, () => false);
const fill = () => ['one', 'two', 'three', 'four', 'five'].reduce(enqueue, []);

describe('toast overflow', () => {
    it('waits to start overflow timers and promotes the oldest overflow into the bottom slot', () => {
        const queue = fill();
        expect(queue.map(({ enqueuedAt }) => enqueuedAt)).toEqual([100, 100, 100, undefined, undefined]);

        const promoted = removeToast(queue, 'one', 1_000);
        expect(promoted.map(({ key }) => key)).toEqual(['four', 'two', 'three', 'five']);
        expect(promoted.map(({ enqueuedAt }) => enqueuedAt)).toEqual([1_000, 100, 100, undefined]);

        const afterDismiss = removeToast(promoted, 'five', 2_000);
        expect(afterDismiss.map(({ key }) => key)).toEqual(['four', 'two', 'three']);
        expect(removeToast(afterDismiss, 'two', 3_000).map(({ key }) => key)).toEqual(['four', 'three']);
    });

    it('gives an explicit deadline a visible slot and preserves the displaced Undo time', () => {
        const queue = appendToast(fill(), { ...toast('lock'), enqueuedAt: 120, fixedStart: true }, 150, () => false);
        expect(queue.map(({ key }) => key)).toEqual(['lock', 'one', 'two', 'three', 'four', 'five']);
        expect(queue[0].enqueuedAt).toBe(120);
        expect(queue[3].enqueuedAt).toBeUndefined();

        const promoted = removeToast(queue, 'lock', 200);
        expect(promoted[0]).toMatchObject({ key: 'three', enqueuedAt: 150 });
    });

    it('caps the layout clearance at three rows and five layers', () => {
        expect(toastClearance(3, 64)).toBe(192);
        expect(toastClearance(4, 64)).toBe(198);
        expect(toastClearance(60, 64)).toBe(222);
    });
});
