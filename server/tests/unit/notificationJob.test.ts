import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
    onEnqueue: vi.fn(),
    processPending: vi.fn(),
    queueLength: vi.fn(),
}));
vi.mock('util/notification.util', () => ({
    processPendingNotifications: fake.processPending,
    onEnqueue: fake.onEnqueue,
    queueLength: fake.queueLength,
}));
vi.mock('util/logger.util', () => ({ default: { info: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-25T08:13:00Z'));
    fake.processPending.mockResolvedValue(undefined);
    fake.queueLength.mockResolvedValue(1);
});

afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
});

describe('notification worker wake-ups', () => {
    it('waits until the next delivery pass for a regular notification', async () => {
        const { start } = await import('job/notification.job');
        start();
        await vi.advanceTimersByTimeAsync(0);
        fake.processPending.mockClear();

        const onEnqueue = fake.onEnqueue.mock.calls[0]![0] as (wakeImmediately: boolean) => void;
        onEnqueue(false);
        await vi.advanceTimersByTimeAsync(4999);
        expect(fake.processPending).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(fake.processPending.mock.calls.map(([channel]) => channel)).toEqual(['email', 'phone']);
    });

    it('wakes both delivery channels immediately for an urgent notification', async () => {
        const { start } = await import('job/notification.job');
        start();
        await vi.advanceTimersByTimeAsync(0);
        fake.processPending.mockClear();

        const onEnqueue = fake.onEnqueue.mock.calls[0]![0] as (wakeImmediately: boolean) => void;
        onEnqueue(false);
        onEnqueue(true);
        expect(fake.processPending.mock.calls.map(([channel]) => channel)).toEqual(['email', 'phone']);
    });
    it('keeps polling when a new notification arrives while checking whether the queue drained', async () => {
        const { start } = await import('job/notification.job');
        start();
        await vi.advanceTimersByTimeAsync(0);
        fake.processPending.mockClear();
        let reportLength!: (length: number) => void;
        fake.queueLength.mockReturnValueOnce(new Promise((resolve) => (reportLength = resolve)));

        const onEnqueue = fake.onEnqueue.mock.calls[0]![0] as (wakeImmediately: boolean) => void;
        onEnqueue(false);
        await vi.advanceTimersByTimeAsync(5000);
        expect(fake.processPending).toHaveBeenCalledTimes(2);
        onEnqueue(false);
        reportLength(0);
        await vi.advanceTimersByTimeAsync(5000);
        expect(fake.processPending).toHaveBeenCalledTimes(4);
    });
});
