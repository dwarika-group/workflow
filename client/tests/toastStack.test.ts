import { describe, expect, it } from 'vitest';
import { appendToast, removeToast, replaceToast } from 'providers/ToastProvider/ToastProvider.model';
import type { InternalItem } from 'providers/ToastProvider/ToastProvider.types';
import {
    getToastChannels,
    TOAST_MESSAGE_MAX_LINES,
    toastClearance,
    toastMessageSx,
} from 'providers/ToastProvider/ToastStack.model';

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
        expect(toastClearance(0, 0, true)).toBe(0);
        expect(toastClearance(1, 0, true)).toBe(64);
        expect(toastClearance(60, 0, true)).toBe(64);
        expect(toastClearance(1, 0, false)).toBe(64);
    });

    it('wraps long messages and clamps them at five lines', () => {
        expect(TOAST_MESSAGE_MAX_LINES).toBe(5);
        expect(toastMessageSx).toMatchObject({
            display: '-webkit-box',
            WebkitLineClamp: 5,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            overflowWrap: 'anywhere',
        });
        expect(toastMessageSx).not.toHaveProperty('whiteSpace');
    });

    it('reserves the measured height of a taller multiline toast plus the gap', () => {
        expect(toastClearance(0, 120, true)).toBe(0);
        expect(toastClearance(1, 52, true)).toBe(64);
        expect(toastClearance(3, 120, true)).toBe(132);
        expect(toastClearance(1, 120, false)).toBe(132);
    });

    it('keeps a replaced toast in place and restarts its countdown', () => {
        const note = { ...toast('note'), replaceKey: 'note' };
        const queue = [note, toast('other')].reduce<InternalItem[]>(
            (items, item) => appendToast(items, item, 100, () => false),
            [],
        );
        const update = { ...toast('fresh'), message: 'Note will be updated', replaceKey: 'note' };
        const replaced = replaceToast(queue, update, 900, () => false);

        expect(replaced?.key).toBe('note');
        expect(replaced?.queue.map((entry) => [entry.key, entry.message, entry.enqueuedAt])).toEqual([
            ['note', 'Note will be updated', 900],
            ['other', 'other', undefined],
        ]);
        expect(replaceToast(queue, { ...toast('waiting'), replaceKey: 'other' }, 900, () => false)).toBeNull();
    });

    it('resets the time a waiting replaced toast already used', () => {
        const queue = [toast('active'), { ...toast('paused'), replaceKey: 'note', elapsedMs: 400 }];
        const replaced = replaceToast(queue, { ...toast('fresh'), replaceKey: 'note' }, 900, () => false);

        expect(replaced?.queue[1]).toMatchObject({ key: 'paused', enqueuedAt: undefined, elapsedMs: undefined });
    });

    it('never replaces a toast that is already leaving', () => {
        const queue = appendToast([], { ...toast('note'), replaceKey: 'note' }, 100, () => false);

        expect(replaceToast(queue, { ...toast('fresh'), replaceKey: 'note' }, 900, (key) => key === 'note')).toBeNull();
    });
});
