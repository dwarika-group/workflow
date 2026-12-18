import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateLeaveBody } from 'modules/timetables/leaves/leaves.types';

const mocks = vi.hoisted(() => ({
    findUnique: vi.fn(),
    findEmployee: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    cacheSet: vi.fn(),
    cacheDelete: vi.fn(),
    dropByPattern: vi.fn(),
    invalidateLeave: vi.fn(),
}));

vi.mock('config/database.config', () => {
    const transaction = {
        employee: { findUnique: mocks.findEmployee },
        timetableLeave: {
            findFirst: mocks.findFirst,
            findUnique: mocks.findUnique,
            update: mocks.update,
            delete: mocks.delete,
        },
        $queryRaw: vi.fn(),
    };
    return {
        prisma: { ...transaction, $transaction: (run: (client: typeof transaction) => unknown) => run(transaction) },
    };
});
vi.mock('config/cache.config', () => ({
    jitter: (ttl: number) => ttl,
    REDIS_TTL: 60,
    PAGE_SIZE: 10,
}));
vi.mock('config/redisRecord.config', () => ({ redisRecord: { set: mocks.cacheSet } }));
vi.mock('util/cacheBuild.util', () => ({
    dropCached: async (keys: string[]) => {
        if (keys.length) mocks.cacheDelete(keys);
    },
    dropCachedPattern: mocks.dropByPattern,
    settleCached: async () => {},
}));
vi.mock('util/office.util', () => ({
    invalidateLeave: mocks.invalidateLeave,
    createCalendar: async () => ({ officeCloseReason: () => null }),
}));

let service: typeof import('modules/timetables/leaves/leaves.service');

const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
const stored = (date = '2026-11-18') => ({ id: 'leave', employee_id: 'original-employee', date: day(date) });
const body = (date = '2026-11-18'): UpdateLeaveBody => ({
    employee_id: 'new-employee',
    note: 'Updated leave request',
    status: 'LEAVE',
    date: day(date),
});

const load = async (timezone: string, now: string) => {
    vi.stubEnv('TIMEZONE', timezone);
    vi.setSystemTime(new Date(now));
    vi.resetModules();
    service = await import('modules/timetables/leaves/leaves.service');
};

const expectNoMutation = () => {
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.delete).not.toHaveBeenCalled();
    expect(mocks.cacheSet).not.toHaveBeenCalled();
    expect(mocks.cacheDelete).not.toHaveBeenCalled();
    expect(mocks.dropByPattern).not.toHaveBeenCalled();
    expect(mocks.invalidateLeave).not.toHaveBeenCalled();
};

beforeEach(async () => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.findUnique.mockResolvedValue(stored());
    mocks.findEmployee.mockResolvedValue({ id: 'new-employee', deleted_at: null });
    mocks.update.mockImplementation(async ({ data }: { data: UpdateLeaveBody }) => ({ id: 'leave', ...data }));
    await load('Asia/Kolkata', '2026-11-17T19:00:00.000Z');
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe('past leave changes', () => {
    it('rejects modification using the stored date even when a future date is supplied', async () => {
        mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

        await expect(service.modifyLeave('leave', body('2026-11-20'))).rejects.toMatchObject({
            code: 409,
            message: 'Cannot modify past leave.',
        });
        expect(mocks.findUnique).toHaveBeenCalledWith({
            where: { id: 'leave' },
            select: { id: true, employee_id: true, date: true },
        });
        expectNoMutation();
    });

    it('rejects withdrawal of a past leave before deleting or invalidating caches', async () => {
        mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

        await expect(service.deleteLeave('leave')).rejects.toMatchObject({
            code: 409,
            message: 'Cannot withdraw past leave.',
        });
        expect(mocks.findUnique).toHaveBeenCalledWith({
            where: { id: 'leave' },
            select: { id: true, employee_id: true, date: true },
        });
        expectNoMutation();
    });

    it('answers a missing record with a conflict on modify and a no-op on withdraw', async () => {
        mocks.findUnique.mockResolvedValue(null);

        await expect(service.modifyLeave('missing', body())).rejects.toMatchObject({
            code: 409,
            message: 'Leave no longer exists.',
        });
        await expect(service.deleteLeave('missing')).resolves.toBe(false);
        expectNoMutation();
    });

    it.each(['2026-11-18', '2026-11-19'])('allows modification and withdrawal of %s', async (date) => {
        mocks.findUnique.mockResolvedValue(stored(date));

        await expect(service.modifyLeave('leave', body(date))).resolves.toMatchObject({
            id: 'leave',
            date,
            employee_id: 'new-employee',
        });
        expect(mocks.update).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 'leave' }, data: body(date) }),
        );
        expect(mocks.invalidateLeave).toHaveBeenCalledWith('original-employee');
        expect(mocks.invalidateLeave).toHaveBeenCalledWith('new-employee');

        await expect(service.deleteLeave('leave')).resolves.toBe(true);
        expect(mocks.delete).toHaveBeenCalledWith({ where: { id: 'leave' } });
    });

    it('rejects moving a current record to yesterday', async () => {
        await expect(service.modifyLeave('leave', body('2026-11-17'))).rejects.toMatchObject({ code: 409 });
        expectNoMutation();
    });

    it('lets a scoped employee change only their own current or future leave', async () => {
        const ownerId = 'original-employee';
        const ownBody = { ...body('2026-11-19'), employee_id: ownerId };
        await expect(service.modifyLeave('leave', ownBody, 'other-employee')).rejects.toMatchObject({ code: 403 });
        await expect(service.modifyLeave('leave', body(), ownerId)).rejects.toMatchObject({ code: 403 });
        await expect(service.deleteLeave('leave', 'other-employee')).rejects.toMatchObject({ code: 403 });
        expectNoMutation();
        await expect(service.modifyLeave('leave', ownBody, ownerId)).resolves.toMatchObject({ employee_id: ownerId });
        await expect(service.deleteLeave('leave', ownerId)).resolves.toBe(true);
    });

    it('locks yesterday as soon as the configured timezone crosses midnight', async () => {
        vi.setSystemTime(new Date('2026-11-18T18:30:00.000Z'));

        await expect(service.modifyLeave('leave', body('2026-11-20'))).rejects.toMatchObject({ code: 409 });
        await expect(service.deleteLeave('leave')).rejects.toMatchObject({ code: 409 });
        expectNoMutation();
    });

    it('keeps the current date editable west of UTC even when UTC is already tomorrow', async () => {
        await load('America/Los_Angeles', '2026-11-18T06:30:00.000Z');
        mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

        await expect(service.modifyLeave('leave', body('2026-11-17'))).resolves.toMatchObject({ date: '2026-11-17' });
        await expect(service.deleteLeave('leave')).resolves.toBe(true);
    });
});
