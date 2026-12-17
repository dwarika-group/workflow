import { afterEach, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { redis, scanKeys } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { emitToAll } from 'core/emitter';
import { deactivateEmployee, restore } from 'modules/employees/employees.service';
import { score } from 'modules/performance/performance.service';
import { run } from 'modules/performance/leaderboard/leaderboard.job';
import {
    findLeaderboard,
    findEmployeesForDay,
    upsertDailyScores,
} from 'modules/performance/leaderboard/leaderboard.model';
import {
    invalidateLeaderboard,
    listLeaderboard,
    rankLeaderboard,
} from 'modules/performance/leaderboard/leaderboard.service';
import { iList } from 'modules/performance/leaderboard/leaderboard.validation';
import { createEmployee, createScope } from '../fixtures';

vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll: vi.fn(),
}));

const date = new Date('2098-01-02T00:00:00.000Z');
const nextDate = new Date('2098-01-03T00:00:00.000Z');
const previousYear = new Date('2097-12-31T00:00:00.000Z');
const configuredLimit = Number(process.env.LEADERBOARD_MAX);
const listKey = `performance:leaderboard:list:v1:${Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10}`;
let scope = createScope();

afterEach(async () => {
    await prisma.performanceLeaderboard.deleteMany({ where: { date: { in: [date, nextDate, previousYear] } } });
    await prisma.checklistTask.deleteMany({ where: { name: 'Leaderboard test task', planned_at: date } });
    await invalidateLeaderboard();
    await scope.cleanup();
    scope = createScope();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

it('uses the same daily grade, updates retries, and invalidates Redis before announcing updated standings', async () => {
    const { id } = await createEmployee(scope, 'Nightly leaderboard');
    const task = await prisma.checklistTask.create({
        data: { assigner_id: id, doer_id: id, name: 'Leaderboard test task', planned_at: date, completed_at: date },
    });
    await prisma.performanceLeaderboard.create({
        data: { employee_id: id, date: nextDate, points: 10 },
    });

    expect((await score(id, date, date)).grade).toBe('D+');
    const previousStandings = await listLeaderboard();
    expect(await redis.get(listKey)).not.toBeNull();
    expect(await scanKeys('performance:leaderboard:*')).toEqual([listKey]);
    let cacheWhenAnnounced: Promise<string | null> | undefined;
    vi.mocked(emitToAll)
        .mockClear()
        .mockImplementationOnce(() => {
            cacheWhenAnnounced = redis.get(listKey);
        });
    vi.setSystemTime(new Date('2098-01-02T18:31:00Z'));
    await run();
    expect(await cacheWhenAnnounced).toBeNull();
    expect(await redis.get(listKey)).toBeNull();
    expect(emitToAll).toHaveBeenCalledExactlyOnceWith('performance:leaderboard:update', { date: '2098-01-02' });
    expect(await listLeaderboard()).not.toEqual(previousStandings);

    await prisma.checklistTask.update({ where: { id: task.id }, data: { completed_at: null } });
    expect((await score(id, date, date)).grade).toBe('E-');
    await run(date);
    expect(await redis.get(listKey)).toBeNull();
    const scores = await prisma.performanceLeaderboard.findMany({
        where: { employee_id: id },
        orderBy: { date: 'asc' },
    });
    expect(scores.map(({ points }) => points)).toEqual([1, 10]);
});

it('ranks all-time scores with grade weights, gives employees with no rows 500, and ranks before rounding', async () => {
    await invalidateLeaderboard();
    const cases = [
        { points: [10, 10, 9], expected: 629 },
        { points: [5, 6], expected: 524 },
        { points: [2, 3, 1, 2], expected: 261 },
        { points: [], expected: 500 },
        { points: [6], expected: 533 },
        { points: [6, 5], expected: 524 },
    ];
    const days = [previousYear, date, nextDate, new Date('2098-01-04T00:00:00.000Z')];
    const ids: string[] = [];
    for (const [index, { points }] of cases.entries()) {
        const { id } = await createEmployee(scope, `Leaderboard calculation ${index}`);
        ids.push(id);
        if (points.length) {
            await prisma.performanceLeaderboard.createMany({
                data: points.map((value, i) => ({ employee_id: id, date: days[i]!, points: value })),
            });
        }
    }
    try {
        const ranked = rankLeaderboard(await findLeaderboard(500));
        const entries = ids.map((id) => ranked.find(({ employee_id }) => employee_id === id)!);
        expect(entries.map(({ rankScore }) => rankScore)).toEqual(cases.map(({ expected }) => expected));
        expect(entries[1]!.rank).toBe(entries[5]!.rank);
        expect(entries[4]!.rank).toBeLessThan(entries[5]!.rank);
        expect(entries[5]!.rank).toBeLessThan(entries[3]!.rank);
        expect(await findLeaderboard(1)).toMatchObject([{ employee_id: ids[0], rankScore: 629 }]);
    } finally {
        await prisma.performanceLeaderboard.deleteMany({ where: { employee_id: { in: ids } } });
    }
});

it('excludes inactive employees from the standings and from daily writes', async () => {
    const { id } = await createEmployee(scope, 'Leaderboard deactivation');
    await prisma.performanceLeaderboard.create({ data: { employee_id: id, date, points: 10 } });
    await invalidateLeaderboard();
    expect(await listLeaderboard()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 545 }));

    await deactivateEmployee(id);
    expect(await listLeaderboard()).not.toContainEqual(expect.objectContaining({ employee_id: id }));
    expect(await findEmployeesForDay(date)).not.toContainEqual({ id });
    expect(await upsertDailyScores([{ employee_id: id, date: nextDate, points: 10 }])).toBe(0);

    await restore(id);
    expect(await listLeaderboard()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 545 }));
});

it('accepts no leaderboard query parameters', () => {
    expect(iList.schema.safeParse({}).success).toBe(true);
    expect(iList.schema.safeParse({ year: 2098 }).success).toBe(false);
});

it('keeps distinct ranks when scores round to the same number', () => {
    const ranks = rankLeaderboard([
        { employee_id: 'higher', numerator: 2501, denominator: 500, rankScore: 500200 },
        { employee_id: 'lower', numerator: 2506, denominator: 501, rankScore: 500200 },
    ]);
    expect(ranks.map(({ rank }) => rank)).toEqual([1, 2]);
});

it('uses consecutive rank numbers after a tie', () => {
    const rows = [10, 9, 8, 8, 8, 7].map((points, index) => ({
        employee_id: String(index),
        numerator: points + 50,
        denominator: 11,
        rankScore: Math.round((100 * (points + 50)) / 11),
    }));
    expect(rankLeaderboard(rows).map(({ rank }) => rank)).toEqual([1, 2, 3, 3, 3, 4]);
});

it('ignores the previously deployed Redis cache', async () => {
    const legacyRevisionKey = 'performance:leaderboard:weighted:scale-100000:revision';
    const legacyRevision = 'old-scale';
    const configuredLimit = Number(process.env.LEADERBOARD_MAX);
    const limit = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;
    const legacyListKey = `performance:leaderboard:list:weighted:scale-100000:${limit}:${legacyRevision}`;
    const { id } = await createEmployee(scope, 'Leaderboard cache upgrade');
    await prisma.performanceLeaderboard.create({ data: { employee_id: id, date, points: 10 } });
    await redis.set(legacyRevisionKey, legacyRevision, 'EX', 60);
    await redisRecord.set(legacyListKey, [{ employee_id: id, numerator: 60, denominator: 11, rankScore: 55 }], 60);
    try {
        await invalidateLeaderboard();
        expect(await listLeaderboard()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 545 }));
    } finally {
        await redis.del(legacyRevisionKey, legacyListKey);
    }
});
