import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Frequency } from 'util/repeating.util';

const fake = vi.hoisted(() => ({
    findMany: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    enqueue: vi.fn(),
    emit: vi.fn(),
    logError: vi.fn(),
}));

vi.mock('config/database.config', () => ({
    prisma: { broadcastMessage: { findMany: fake.findMany, findFirst: fake.findFirst, updateMany: fake.updateMany } },
}));
vi.mock('config/cache.config', () => ({
    redis: { del: vi.fn().mockResolvedValue(1) },
    REDIS_TTL: 3600,
    PAGE_SIZE: 100,
}));
vi.mock('modules/broadcasts/broadcasts.service', () => ({
    invalidateBroadcastIds: vi.fn().mockResolvedValue(undefined),
    dropBroadcastSearchCache: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('core/emitter', () => ({ emitToAll: fake.emit }));
vi.mock('util/logger.util', () => ({ default: { error: fake.logError, warn: vi.fn() } }));
vi.mock('util/notification.util', () => ({
    enqueueNotification: fake.enqueue,
    toWhatsappNumber: (code: string, phone: string) => code.slice(1) + phone,
}));

const timestamp = Date.parse('2026-11-25T08:13:00.000Z');
const recipient = {
    employee: { phone_code: '+1', phone: '5555551111', email: null, deleted_at: null, members: [] },
};
const scheduled = (id: string, scheduledAt: number, frequency: Frequency | null = null) => ({
    id,
    message: id,
    cc_family: false,
    scheduled_at: new Date(scheduledAt),
    executed_at: null as Date | null,
    frequency,
    recipients: [recipient],
});

let broadcasts: ReturnType<typeof scheduled>[];

beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(timestamp);
    broadcasts = [];

    fake.findMany.mockImplementation(async ({ where }) =>
        where.executed_at === null
            ? broadcasts.filter((row) => !row.executed_at && row.scheduled_at <= where.OR[1].scheduled_at.lte)
            : broadcasts.filter((row) => row.executed_at && row.frequency),
    );
    fake.findFirst.mockImplementation(
        async ({ where }) =>
            broadcasts
                .filter((row) => !row.executed_at && row.scheduled_at > where.scheduled_at.gt)
                .sort((a, b) => a.scheduled_at.getTime() - b.scheduled_at.getTime())[0] ?? null,
    );
    fake.updateMany.mockImplementation(async ({ where, data }) => {
        const row = broadcasts.find((item) => item.id === where.id && item.executed_at === where.executed_at);
        if (!row) return { count: 0 };
        row.executed_at = data.executed_at;
        return { count: 1 };
    });
    fake.enqueue.mockResolvedValue(true);
});

afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
});

describe('broadcast scheduler', () => {
    it('sends a saved broadcast at its own time without an immediate broadcast or an hourly tick', async () => {
        broadcasts.push(scheduled('scheduled', timestamp + 91_000));
        const { start } = await import('modules/broadcasts/broadcasts.job');

        start();
        await vi.advanceTimersByTimeAsync(90_999);
        expect(fake.enqueue).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(fake.enqueue).toHaveBeenCalledExactlyOnceWith({
            text: 'scheduled',
            phone: '15555551111',
            email: undefined,
        });
        expect(broadcasts[0]!.executed_at?.getTime()).toBe(timestamp + 91_000);
    });

    it('replaces the timer when an earlier broadcast is saved while the job is scanning', async () => {
        broadcasts.push(scheduled('later', timestamp + 600_000));
        let completeScan!: (rows: []) => void;
        fake.findMany.mockReturnValueOnce(new Promise((resolve) => (completeScan = resolve)));
        const { start, wake } = await import('modules/broadcasts/broadcasts.job');

        start();
        broadcasts.push(scheduled('sooner', timestamp + 90_000));
        wake();
        completeScan([]);
        await vi.advanceTimersByTimeAsync(90_000);
        expect(fake.enqueue.mock.calls.map(([item]) => item.text)).toEqual(['sooner']);
        await vi.advanceTimersByTimeAsync(510_000);
        expect(fake.enqueue.mock.calls.map(([item]) => item.text)).toEqual(['sooner', 'later']);
    });

    it('retries a temporarily unavailable database without dropping an overdue broadcast', async () => {
        broadcasts.push(scheduled('overdue', timestamp - 1000));
        fake.findMany.mockRejectedValueOnce(new Error('Database is waking up'));
        const { start } = await import('modules/broadcasts/broadcasts.job');

        start();
        await vi.advanceTimersByTimeAsync(59_999);
        expect(fake.enqueue).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(fake.enqueue).toHaveBeenCalledOnce();
        expect(broadcasts[0]!.executed_at?.getTime()).toBe(timestamp + 60_000);
    });

    it('wakes for the next occurrence of a previously sent recurring broadcast', async () => {
        const dueAt = timestamp + 90_000;
        const firstAt = dueAt - 24 * 60 * 60 * 1000;
        broadcasts.push({ ...scheduled('repeat', firstAt, 'DAILY'), executed_at: new Date(firstAt) });
        const { start } = await import('modules/broadcasts/broadcasts.job');

        start();
        await vi.advanceTimersByTimeAsync(89_999);
        expect(fake.enqueue).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(fake.enqueue).toHaveBeenCalledOnce();
        expect(broadcasts[0]!.executed_at?.getTime()).toBe(dueAt);
    });
});
