import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BIRTHDAY_GREETINGS } from 'modules/employees/birthday.greetings';

const fake = vi.hoisted(() => ({
    findMany: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    draw: vi.fn(),
    enqueue: vi.fn(),
    logError: vi.fn(),
}));
vi.mock('config/database.config', () => ({ prisma: { employee: { findMany: fake.findMany } } }));
vi.mock('config/cache.config', () => ({ redis: { set: fake.set, del: fake.del, eval: fake.draw } }));
vi.mock('util/logger.util', () => ({ default: { error: fake.logError } }));
vi.mock('util/notification.util', () => ({
    enqueueNotification: fake.enqueue,
    toWhatsappNumber: (code: string, phone: string) => code.slice(1) + phone,
}));

const midnight = Date.parse('2026-11-24T18:30:00.000Z');
const employees = [
    {
        id: 'one',
        name: 'First Person',
        phone_code: '+91',
        phone: '5550000001',
        email: 'one@example.test',
        birth_date: new Date('1990-11-25T00:00:00Z'),
    },
    {
        id: 'two',
        name: 'Second Person',
        phone_code: '+91',
        phone: '5550000002',
        email: null,
        birth_date: new Date('1991-11-25T00:00:00Z'),
    },
];

beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.stubEnv('TIMEZONE', 'Asia/Kolkata');
    vi.stubEnv('ORG_NAME', 'Example Org');
    vi.useFakeTimers();

    const claims = new Set<string>();
    const assignments = new Map<string, number>();
    fake.findMany.mockResolvedValue(employees);
    fake.set.mockImplementation(async (key: string) => {
        if (claims.has(key)) return null;
        claims.add(key);
        return 'OK';
    });
    fake.del.mockImplementation(async (key: string) => Number(claims.delete(key)));
    fake.draw.mockImplementation(async (_script, _keyCount, _assignments, _greetings, employee: string) => {
        const index = assignments.get(employee) ?? assignments.size;
        assignments.set(employee, index);
        return index;
    });
    fake.enqueue.mockResolvedValue(true);
});

afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe('birthday scheduler', () => {
    it('queues the right local day’s greetings at midnight with distinct templates and first names', async () => {
        vi.setSystemTime(midnight - 10_000);
        const { start } = await import('modules/employees/birthday.job');

        start();
        await vi.advanceTimersByTimeAsync(9999);
        expect(fake.findMany).not.toHaveBeenCalled();
        expect(fake.enqueue).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);

        expect(new Set(BIRTHDAY_GREETINGS).size).toBe(100);
        expect(fake.findMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: expect.objectContaining({
                    settings: { none: { name: 'BIRTHDAY_WISH', status: false } },
                }),
            }),
        );
        expect(fake.enqueue.mock.calls.map(([item]) => item.text)).toEqual([
            `🎉 Happy birthday, First! ${BIRTHDAY_GREETINGS[0]}\n— Everyone at Example Org`,
            `🎉 Happy birthday, Second! ${BIRTHDAY_GREETINGS[1]}\n— Everyone at Example Org`,
        ]);
        expect(fake.enqueue.mock.calls[0]?.[0]).toMatchObject({
            phone: '915550000001',
            email: 'one@example.test',
        });
    });

    it('retries after one minute if the database is temporarily unavailable', async () => {
        vi.setSystemTime(midnight);
        fake.findMany.mockRejectedValueOnce(new Error('Database is waking up'));
        const { start } = await import('modules/employees/birthday.job');

        start();
        await vi.advanceTimersByTimeAsync(59_999);
        expect(fake.enqueue).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(fake.enqueue).toHaveBeenCalledTimes(2);
    });

    it('retries a failed queue attempt without resending another employee’s greeting', async () => {
        vi.setSystemTime(midnight);
        fake.enqueue.mockRejectedValueOnce(new Error('Queue unavailable'));
        const { start } = await import('modules/employees/birthday.job');

        start();
        await vi.advanceTimersByTimeAsync(60_000);
        const phones = fake.enqueue.mock.calls.map(([item]) => item.phone);
        expect(phones).toEqual(['915550000001', '915550000002', '915550000001']);
        expect(fake.enqueue.mock.calls[0]?.[0].text).toBe(fake.enqueue.mock.calls[2]?.[0].text);
    });
});
