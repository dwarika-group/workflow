import { afterEach, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { redis, scanKeys } from 'config/cache.config';
import { emitToAll } from 'core/emitter';
import { deactivateEmployee, restore } from 'modules/employees/employees.service';
import { score } from 'modules/performance/performance.service';
import { run } from 'modules/performance/leaderboard/leaderboard.job';
import {
    findLeaderboard,
    findEmployeesForDay,
    upsertDailyScores,
} from 'modules/performance/leaderboard/leaderboard.model';
import { rankLeaderboard } from 'modules/performance/leaderboard/leaderboard.controller';
import { invalidateLeaderboard, listLeaderboard } from 'modules/performance/leaderboard/leaderboard.service';
import { iList } from 'modules/performance/leaderboard/leaderboard.validation';
import { createEmployee, createScope } from '../fixtures';

vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll: vi.fn(),
}));

const date = new Date('2098-01-02T00:00:00.000Z');
const nextDate = new Date('2098-01-03T00:00:00.000Z');
const previousYear = new Date('2097-12-31T00:00:00.000Z');
const revisionKey = 'performance:leaderboard:smoothed:revision';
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
    const firstRevision = await redis.get(revisionKey);
    expect(firstRevision).not.toBeNull();
    const [previousCacheKey] = await scanKeys(`performance:leaderboard:list:smoothed:*:${firstRevision}`);
    expect(previousCacheKey).toBeDefined();
    let revisionWhenAnnounced: Promise<string | null> | undefined;
    vi.mocked(emitToAll)
        .mockClear()
        .mockImplementationOnce(() => {
            revisionWhenAnnounced = redis.get(revisionKey);
        });
    vi.setSystemTime(new Date('2098-01-02T18:31:00Z'));
    await run();
    expect(await revisionWhenAnnounced).toBeNull();
    expect(await redis.get(previousCacheKey!)).toBeNull();
    expect(await redis.get(revisionKey)).toBeNull();
    expect(emitToAll).toHaveBeenCalledExactlyOnceWith('performance:leaderboard:update', { date: '2098-01-02' });
    expect(await listLeaderboard()).not.toEqual(previousStandings);

    await prisma.checklistTask.update({ where: { id: task.id }, data: { completed_at: null } });
    expect((await score(id, date, date)).grade).toBe('E-');
    await run(date);
    expect(await redis.get(revisionKey)).toBeNull();
    const scores = await prisma.performanceLeaderboard.findMany({
        where: { employee_id: id },
        orderBy: { date: 'asc' },
    });
    expect(scores.map(({ points }) => points)).toEqual([1, 10]);
});

it('ranks all-time scores, gives employees with no rows 50, and ranks before rounding', async () => {
    await invalidateLeaderboard();
    const cases = [
        { points: [10, 10, 9], expected: 61 },
        { points: [4, 6], expected: 50 },
        { points: [2, 3, 1, 2], expected: 41 },
        { points: [], expected: 50 },
        { points: [6], expected: 51 },
        { points: [6, 5], expected: 51 },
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
        expect(entries[1]!.rank).toBe(entries[3]!.rank);
        expect(entries[4]!.rank).toBeLessThan(entries[5]!.rank);
        expect(await findLeaderboard(1)).toMatchObject([{ employee_id: ids[0], rankScore: 61 }]);
    } finally {
        await prisma.performanceLeaderboard.deleteMany({ where: { employee_id: { in: ids } } });
    }
});

it('excludes inactive employees from the standings and from daily writes', async () => {
    const { id } = await createEmployee(scope, 'Leaderboard deactivation');
    await prisma.performanceLeaderboard.create({ data: { employee_id: id, date, points: 10 } });
    await invalidateLeaderboard();
    expect(await listLeaderboard()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 55 }));

    await deactivateEmployee(id);
    expect(await listLeaderboard()).not.toContainEqual(expect.objectContaining({ employee_id: id }));
    expect(await findEmployeesForDay(date)).not.toContainEqual({ id });
    expect(await upsertDailyScores([{ employee_id: id, date: nextDate, points: 10 }])).toBe(0);

    await restore(id);
    expect(await listLeaderboard()).toContainEqual(expect.objectContaining({ employee_id: id, rankScore: 55 }));
});

it('accepts no leaderboard query parameters', () => {
    expect(iList.schema.safeParse({}).success).toBe(true);
    expect(iList.schema.safeParse({ year: 2098 }).success).toBe(false);
});
