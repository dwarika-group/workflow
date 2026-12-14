import { describe, expect, it } from 'vitest';
import { appendToast, removeToast } from 'providers/ToastProvider/ToastProvider.model';
import type { InternalItem } from 'providers/ToastProvider/ToastProvider.types';
import { getToastChannels, toastClearance } from 'providers/ToastProvider/ToastStack.model';

const toast = (key: string, undo = true): InternalItem => ({ key, message: key, undo, onCommit: () => {} });
const enqueue = (queue: InternalItem[], key: string) => appendToast(queue, toast(key), 100, () => false);
const fill = () => ['one', 'two', 'three', 'four', 'five'].reduce(enqueue, []);

describe('toast channels', () => {
    it('starts one timer per channel and promotes the oldest waiting toast in that channel', () => {
        const queue = ['message', 'another message'].reduce(
            (items, key) => appendToast(items, toast(key, false), 200, () => false),
            fill(),
        );
        const [undo, messages] = getToastChannels(queue);
        expect(undo?.map(({ enqueuedAt }) => enqueuedAt)).toEqual([100, undefined, undefined, undefined, undefined]);
        expect(messages?.map(({ enqueuedAt }) => enqueuedAt)).toEqual([200, undefined]);

        const promoted = removeToast(queue, 'one', 1_000);
        expect(getToastChannels(promoted)[0]?.[0]).toMatchObject({ key: 'two', enqueuedAt: 1_000 });
        expect(getToastChannels(promoted)[1]?.[0]).toMatchObject({ key: 'message', enqueuedAt: 200 });

        const nextMessage = removeToast(promoted, 'message', 2_000);
        expect(getToastChannels(nextMessage)[1]?.[0]).toMatchObject({ key: 'another message', enqueuedAt: 2_000 });
        expect(getToastChannels(nextMessage)[0]?.[0]).toMatchObject({ key: 'two', enqueuedAt: 1_000 });
    });

    it('gives an explicit deadline the Undo slot and preserves the displaced Undo time', () => {
        const queue = appendToast(fill(), { ...toast('lock'), enqueuedAt: 120, fixedStart: true }, 150, () => false);
        expect(queue.map(({ key }) => key)).toEqual(['lock', 'one', 'two', 'three', 'four', 'five']);
        expect(queue[0]?.enqueuedAt).toBe(120);
        expect(queue[1]?.enqueuedAt).toBeUndefined();

        const promoted = removeToast(queue, 'lock', 200);
        expect(promoted[0]).toMatchObject({ key: 'one', enqueuedAt: 150 });
    });

    it('reserves room for one toast regardless of how many are waiting in the channel', () => {
        expect(toastClearance(0, 64)).toBe(0);
        expect(toastClearance(1, 64)).toBe(64);
        expect(toastClearance(60, 64)).toBe(64);
    });
});
