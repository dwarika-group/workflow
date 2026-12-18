import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Frequency } from 'util/repeating.util';

const fake = vi.hoisted(() => ({
    findMany: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    enqueue: vi.fn(),
    emit: vi.fn(),
    logError: vi.fn(),
    cache: new Map<string, string>(),
}));

vi.mock('config/database.config', () => ({
    prisma: { broadcastMessage: { findMany: fake.findMany, findFirst: fake.findFirst, updateMany: fake.updateMany } },
}));
vi.mock('config/cache.config', () => ({
    redis: {
        del: async (...keys: string[]) => keys.filter((key) => fake.cache.delete(key)).length,
        get: async (key: string) => fake.cache.get(key) ?? null,
        mget: async (...keys: string[]) => keys.map((key) => fake.cache.get(key) ?? null),
        set: async (key: string, value: string) => fake.cache.set(key, value),
    },
    dropKeys: async (keys: string[]) => keys.forEach((key) => fake.cache.delete(key)),
    dropByPattern: async () => undefined,
    singleFlight: (_key: string, load: () => Promise<unknown>) => load(),
    jitter: (ttl: number) => ttl,
    REDIS_TTL: 3600,
    PAGE_SIZE: 100,
}));
vi.mock('modules/broadcasts/broadcasts.service', () => ({
    markBroadcastChanged: async (id: string) => {
        const { invalidateBroadcastSchedule, refreshBroadcastCache } =
            await import('modules/broadcasts/broadcasts.cache');
        await Promise.all([refreshBroadcastCache(id), invalidateBroadcastSchedule()]);
    },
}));
vi.mock('modules/broadcasts/broadcasts.socket', () => ({ emitBroadcastEvent: fake.emit }));
vi.mock('util/logger.util', () => ({ default: { error: fake.logError, warn: vi.fn() } }));
vi.mock('util/notification.util', () => ({
    enqueueNotification: fake.enqueue,
    toWhatsappNumber: (code: string, phone: string) => code.slice(1) + phone,
}));

const timestamp = Date.parse('2026-11-25T08:13:00.000Z');
const recipient = {
    employee_id: 'recipient',
    employee: { phone_code: '+1', phone: '5555551111', email: null, deleted_at: null, members: [] },
};
const scheduled = (id: string, scheduledAt: number, frequency: Frequency | null = null) => ({
    id,
    message: id,
    employee_id: 'author',
    created_at: new Date(timestamp),
    serial_number: 12,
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
    fake.cache.clear();
    vi.stubEnv('ORG_NAME', 'Example Org');

    fake.findMany.mockImplementation(async (args: { where: { id?: { in: string[] } } }) =>
        args.where.id
            ? broadcasts.filter((row) => args.where.id!.in.includes(row.id))
            : broadcasts.filter((row) => !row.executed_at || row.frequency),
    );
    const matchesState = (
        row: ReturnType<typeof scheduled>,
        where: { id: string; executed_at: Date | null; frequency: Frequency | null },
    ) =>
        row.id === where.id &&
        row.executed_at?.getTime() === where.executed_at?.getTime() &&
        row.frequency === where.frequency;

    fake.findFirst.mockImplementation(async ({ where }) => broadcasts.find((row) => matchesState(row, where)) ?? null);
    fake.updateMany.mockImplementation(async ({ where, data }) => {
        const row = broadcasts.find((item) => matchesState(item, where));
        if (!row) return { count: 0 };
        row.executed_at = data.executed_at;
        return { count: 1 };
    });
    fake.enqueue.mockResolvedValue(true);
});

afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllEnvs();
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
            subject: 'Broadcast #12 — Example Org',
            phone: '15555551111',
            email: undefined,
        });
        expect(broadcasts[0]!.executed_at?.getTime()).toBe(timestamp + 91_000);
        expect(fake.findMany.mock.calls.filter(([args]) => !args.where.id)).toHaveLength(1);
        expect(fake.emit).toHaveBeenCalledWith('broadcasts:send', {
            broadcast: {
                id: 'scheduled',
                employee_id: 'author',
                broadcast: expect.objectContaining({
                    is_scheduled: false,
                    executed_at: new Date(timestamp + 91_000),
                    scheduled_at: new Date(timestamp + 91_000),
                    recipient_ids: ['recipient'],
                }),
            },
        });
    });

    it('replaces the timer when an earlier broadcast is saved while the job is scanning', async () => {
        broadcasts.push(scheduled('later', timestamp + 600_000));
        let completeScan!: (rows: []) => void;
        fake.findMany.mockReturnValueOnce(new Promise((resolve) => (completeScan = resolve)));
        const { start, wake } = await import('modules/broadcasts/broadcasts.job');
        const { invalidateBroadcastSchedule } = await import('modules/broadcasts/broadcasts.cache');

        start();
        await vi.advanceTimersByTimeAsync(0);
        const dropped = invalidateBroadcastSchedule();
        broadcasts.push(scheduled('sooner', timestamp + 90_000));
        wake();
        completeScan([]);
        await dropped;
        await vi.advanceTimersByTimeAsync(90_000);
        expect(fake.enqueue.mock.calls.map(([item]) => item.text)).toEqual(['sooner']);
        await vi.advanceTimersByTimeAsync(510_000);
        expect(fake.enqueue.mock.calls.map(([item]) => item.text)).toEqual(['sooner', 'later']);
    });

    it('reuses the schedule across idle hourly checks without querying recipients', async () => {
        broadcasts.push(scheduled('later', timestamp + 4 * 60 * 60_000));
        const { start } = await import('modules/broadcasts/broadcasts.job');

        start();
        await vi.advanceTimersByTimeAsync(3 * 60 * 60_000);
        expect(fake.findMany).toHaveBeenCalledOnce();
        expect(fake.findFirst).not.toHaveBeenCalled();
        expect(fake.enqueue).not.toHaveBeenCalled();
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
