import { LEADERBOARD_LIST_KEY } from 'modules/performance/leaderboard/leaderboard.constants';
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
import { PAGINATION_MAX } from 'config/env.config';

vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll: vi.fn(),
}));

const date = new Date('2098-01-02T00:00:00.000Z');
const nextDate = new Date('2098-01-03T00:00:00.000Z');
const previousYear = new Date('2097-12-31T00:00:00.000Z');
const configuredLimit = Number(process.env.LEADERBOARD_MAX);
const leaderboardMax = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;
const listKey = LEADERBOARD_LIST_KEY;
let scope = createScope();
const allStandings = async () => {
    const entries: Awaited<ReturnType<typeof listLeaderboard>>['entries'] = [];
    for (let page = 1; ; page++) {
        const result = await listLeaderboard(page);
        entries.push(...result.entries);
        if (!result.pagination.has_next) return entries;
    }
};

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
    const previousStandings = await allStandings();
    expect(await redis.get(listKey)).not.toBeNull();
    expect(await scanKeys('v1:performance:leaderboard:*')).toEqual([listKey]);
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
    expect(await allStandings()).not.toEqual(previousStandings);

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

it('ranks scores with grade weights, gives employees with no rows 500000, and ranks before rounding', async () => {
    await invalidateLeaderboard();
    const cases = [
        { points: [10, 10, 9], expected: 628571 },
        { points: [5, 6], expected: 523810 },
        { points: [2, 3, 1, 2], expected: 260870 },
        { points: [], expected: 500000 },
        { points: [6], expected: 533333 },
        { points: [6, 5], expected: 523810 },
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
        expect(await findLeaderboard(1)).toMatchObject([{ employee_id: ids[0], rankScore: 628571 }]);
    } finally {
        await prisma.performanceLeaderboard.deleteMany({ where: { employee_id: { in: ids } } });
    }
});

it('deletes points older than 3 months before saving the day and ranks the remaining points', async () => {
    const { id } = await createEmployee(scope, 'Leaderboard window');
    const expired = new Date('2097-10-02T00:00:00.000Z');
    const kept = new Date('2097-10-03T00:00:00.000Z');
    await prisma.performanceLeaderboard.createMany({
        data: [
            { employee_id: id, date: expired, points: 1 },
            { employee_id: id, date: kept, points: 10 },
        ],
    });
    try {
        vi.setSystemTime(new Date('2098-01-02T18:31:00Z'));
        await run();
        const rows = await prisma.performanceLeaderboard.findMany({
            where: { employee_id: id },
            orderBy: { date: 'asc' },
        });
        expect(rows.map(({ date: day }) => day)).toEqual([kept, date]);
        const [entry] = (await findLeaderboard(500)).filter(({ employee_id }) => employee_id === id);
        expect(entry).toMatchObject({ numerator: 60 + rows[1]!.points * (11 - rows[1]!.points) });
    } finally {
        await prisma.performanceLeaderboard.deleteMany({ where: { employee_id: id } });
    }
});

it('excludes inactive employees from the standings and from daily writes', async () => {
    const { id } = await createEmployee(scope, 'Leaderboard deactivation');
    await prisma.performanceLeaderboard.create({ data: { employee_id: id, date, points: 10 } });
    await invalidateLeaderboard();
    expect(await allStandings()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 545455 }));

    await deactivateEmployee(id);
    expect(await allStandings()).not.toContainEqual(expect.objectContaining({ employee_id: id }));
    expect(await findEmployeesForDay(date)).not.toContainEqual({ id });
    expect(await upsertDailyScores([{ employee_id: id, date: nextDate, points: 10 }])).toBe(0);

    await restore(id);
    expect(await allStandings()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 545455 }));
});

it('pages the capped standings by PAGINATION_MAX and keeps ranks from the ordered set', async () => {
    const ranked = Array.from({ length: PAGINATION_MAX + 1 }, (_, index) => ({
        employee_id: `ranked-${index}`,
        rank: index + 1,
        rankScore: 1000000 - index,
    }));
    await redisRecord.set(listKey, ranked, 60);
    await expect(listLeaderboard()).resolves.toEqual({
        entries: ranked.slice(0, PAGINATION_MAX),
        pagination: { current_page: 1, total_pages: 2, has_next: true },
    });
    await expect(listLeaderboard(2)).resolves.toEqual({
        entries: [ranked[PAGINATION_MAX]],
        pagination: { current_page: 2, total_pages: 2, has_next: false },
    });
});

it('stops paging once LEADERBOARD_MAX standings are listed', async () => {
    await Promise.all(
        Array.from({ length: leaderboardMax + 1 }, (_, index) => createEmployee(scope, `Leaderboard cap ${index}`)),
    );
    await invalidateLeaderboard();
    const standings = await allStandings();
    expect(standings).toHaveLength(leaderboardMax);
    const lastPage = await listLeaderboard(Math.ceil(leaderboardMax / PAGINATION_MAX));
    expect(lastPage.pagination.has_next).toBe(false);
    expect(lastPage.entries).toHaveLength(leaderboardMax - (lastPage.pagination.current_page - 1) * PAGINATION_MAX);
});

it('accepts only a page leaderboard query parameter', () => {
    expect(iList.schema.parse({})).toEqual({ page: 1 });
    expect(iList.schema.parse({ page: '2' })).toEqual({ page: 2 });
    expect(iList.schema.safeParse({ page: 0 }).success).toBe(false);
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
        rankScore: Math.round((100000 * (points + 50)) / 11),
    }));
    expect(rankLeaderboard(rows).map(({ rank }) => rank)).toEqual([1, 2, 3, 3, 3, 4]);
});
