import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateClosureBody } from 'modules/timetables/closures/closures.types';

const mocks = vi.hoisted(() => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    cacheSet: vi.fn(),
    cacheDelete: vi.fn(),
    dropByPattern: vi.fn(),
    invalidateOffice: vi.fn(),
    purgeLeavesByDate: vi.fn(),
}));

vi.mock('config/database.config', () => {
    const transaction = {
        timetableClosure: {
            findFirst: mocks.findFirst,
            findUnique: mocks.findUnique,
            update: mocks.update,
            deleteMany: mocks.delete,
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
    invalidateOffice: mocks.invalidateOffice,
    isHolidayOrWeekClosed: async () => ({ closed: false, reason: null }),
}));
vi.mock('modules/timetables/leaves/leaves.service', () => ({
    purgeLeavesByDate: mocks.purgeLeavesByDate,
    EMPTY_PURGE: { purged: [], converted: [] },
}));

let service: typeof import('modules/timetables/closures/closures.service');

const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
const stored = (date = '2026-11-18') => ({ id: 'closure', date: day(date) });
const body = (date = '2026-11-18', status: UpdateClosureBody['status'] = 'CLOSED'): UpdateClosureBody => ({
    note: 'Updated office closure',
    status,
    date: day(date),
});

const load = async (timezone: string, now: string) => {
    vi.stubEnv('TIMEZONE', timezone);
    vi.setSystemTime(new Date(now));
    vi.resetModules();
    service = await import('modules/timetables/closures/closures.service');
};

const expectNoMutation = () => {
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.delete).not.toHaveBeenCalled();
    expect(mocks.purgeLeavesByDate).not.toHaveBeenCalled();
    expect(mocks.cacheSet).not.toHaveBeenCalled();
    expect(mocks.cacheDelete).not.toHaveBeenCalled();
    expect(mocks.dropByPattern).not.toHaveBeenCalled();
    expect(mocks.invalidateOffice).not.toHaveBeenCalled();
};

beforeEach(async () => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    mocks.findUnique.mockResolvedValue(stored());
    mocks.update.mockImplementation(async ({ data }: { data: UpdateClosureBody }) => ({ id: 'closure', ...data }));
    mocks.purgeLeavesByDate.mockResolvedValue({ purged: [], converted: [] });
    mocks.delete.mockResolvedValue({ count: 1 });
    await load('Asia/Kolkata', '2026-11-17T19:00:00.000Z');
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

describe('past closure changes', () => {
    it.each(['CLOSED', 'HALF_DAY'] as const)(
        'rejects modification to %s using the stored date even when a future date is supplied',
        async (status) => {
            mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

            await expect(service.modifyClosure('closure', body('2026-11-20', status))).rejects.toMatchObject({
                code: 409,
                message: 'Cannot modify past closure.',
            });
            expect(mocks.findUnique).toHaveBeenCalledWith({
                where: { id: 'closure' },
                select: { id: true, date: true },
            });
            expectNoMutation();
        },
    );

    it('rejects withdrawal of a past closure before deleting, cascading, or invalidating caches', async () => {
        mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

        await expect(service.deleteClosure('closure')).rejects.toMatchObject({
            code: 409,
            message: 'Cannot withdraw past closure.',
        });
        expect(mocks.findUnique).toHaveBeenCalledWith({
            where: { id: 'closure' },
            select: { id: true, date: true },
        });
        expectNoMutation();
    });

    it('answers a missing record with a conflict on modify and a no-op on withdraw', async () => {
        mocks.findUnique.mockResolvedValue(null);

        await expect(service.modifyClosure('missing', body())).rejects.toMatchObject({
            code: 409,
            message: 'Closure no longer exists.',
        });
        await expect(service.deleteClosure('missing')).resolves.toBe(false);
        expectNoMutation();
    });

    it.each(['2026-11-18', '2026-11-19'])('allows modification and withdrawal of %s', async (date) => {
        mocks.findUnique.mockResolvedValue(stored(date));

        await expect(service.modifyClosure('closure', body(date))).resolves.toMatchObject({
            closure: { id: 'closure', date, status: 'CLOSED' },
        });
        expect(mocks.update).toHaveBeenCalledWith(
            expect.objectContaining({ where: { id: 'closure' }, data: body(date) }),
        );
        expect(mocks.purgeLeavesByDate).toHaveBeenCalledWith(date, 'CLOSED');
        expect(mocks.invalidateOffice).toHaveBeenCalled();

        await expect(service.deleteClosure('closure')).resolves.toBe(true);
        expect(mocks.delete).toHaveBeenCalledWith({ where: { id: 'closure' } });
    });

    it('preserves leave records when a closure is modified to half day', async () => {
        await expect(service.modifyClosure('closure', body('2026-11-18', 'HALF_DAY'))).resolves.toMatchObject({
            closure: { status: 'HALF_DAY' },
            purgedLeaves: [],
            convertedLeaves: [],
        });
        expect(mocks.purgeLeavesByDate).not.toHaveBeenCalled();
    });

    it('rejects moving a current record to yesterday', async () => {
        await expect(service.modifyClosure('closure', body('2026-11-17'))).rejects.toMatchObject({ code: 409 });
        expectNoMutation();
    });

    it('locks yesterday as soon as the configured timezone crosses midnight', async () => {
        vi.setSystemTime(new Date('2026-11-18T18:30:00.000Z'));

        await expect(service.modifyClosure('closure', body('2026-11-20'))).rejects.toMatchObject({ code: 409 });
        await expect(service.deleteClosure('closure')).rejects.toMatchObject({ code: 409 });
        expectNoMutation();
    });

    it('keeps the current date editable west of UTC even when UTC is already tomorrow', async () => {
        await load('America/Los_Angeles', '2026-11-18T06:30:00.000Z');
        mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

        await expect(service.modifyClosure('closure', body('2026-11-17'))).resolves.toMatchObject({
            closure: { date: '2026-11-17' },
        });
        await expect(service.deleteClosure('closure')).resolves.toBe(true);
    });
});
