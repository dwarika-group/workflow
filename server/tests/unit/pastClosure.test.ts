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
            delete: mocks.delete,
        },
        $queryRaw: vi.fn(),
    };
    return {
        prisma: { ...transaction, $transaction: (run: (client: typeof transaction) => unknown) => run(transaction) },
    };
});
vi.mock('config/cache.config', () => ({
    redis: { set: mocks.cacheSet, del: mocks.cacheDelete },
    jitter: (ttl: number) => ttl,
    REDIS_TTL: 60,
    PAGE_SIZE: 10,
    dropByPattern: mocks.dropByPattern,
}));
vi.mock('util/office.util', () => ({ invalidateOffice: mocks.invalidateOffice }));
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

    it('preserves missing-record errors for both operations', async () => {
        mocks.findUnique.mockResolvedValue(null);

        await expect(service.modifyClosure('missing', body())).rejects.toMatchObject({
            code: 404,
            message: 'Closure could not be found.',
        });
        await expect(service.deleteClosure('missing')).rejects.toMatchObject({
            code: 404,
            message: 'Closure could not be found.',
        });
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

        await expect(service.deleteClosure('closure')).resolves.toBeUndefined();
        expect(mocks.delete).toHaveBeenCalledWith({ where: { id: 'closure' } });
    });

    it('preserves the half-day leave cascade when modification is allowed', async () => {
        const converted = [{ id: 'converted-leave' }];
        mocks.purgeLeavesByDate.mockResolvedValue({ purged: [], converted });

        await expect(service.modifyClosure('closure', body('2026-11-18', 'HALF_DAY'))).resolves.toMatchObject({
            closure: { status: 'HALF_DAY' },
            convertedLeaves: converted,
        });
        expect(mocks.purgeLeavesByDate).toHaveBeenCalledWith('2026-11-18', 'HALF_DAY');
    });

    it('retains requested-date behavior, locking a backdated record on subsequent operations', async () => {
        await expect(service.modifyClosure('closure', body('2026-11-17'))).resolves.toMatchObject({
            closure: { date: '2026-11-17' },
        });
        expect(mocks.update).toHaveBeenCalledOnce();
        mocks.findUnique.mockResolvedValue(stored('2026-11-17'));

        await expect(service.modifyClosure('closure', body())).rejects.toMatchObject({ code: 409 });
        await expect(service.deleteClosure('closure')).rejects.toMatchObject({ code: 409 });
        expect(mocks.update).toHaveBeenCalledOnce();
        expect(mocks.purgeLeavesByDate).toHaveBeenCalledOnce();
        expect(mocks.delete).not.toHaveBeenCalled();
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
        await expect(service.deleteClosure('closure')).resolves.toBeUndefined();
    });
});
