import { afterEach, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { run } from 'modules/performance/leaderboard/leaderboard.job';
import { findLeaderboard } from 'modules/performance/leaderboard/leaderboard.model';
import { invalidateLeaderboard, listLeaderboard } from 'modules/performance/leaderboard/leaderboard.service';
import { pickEmployees } from '../fixtures';

const date = new Date('2098-01-02T00:00:00.000Z');
const nextDate = new Date('2098-01-03T00:00:00.000Z');
const previousYear = new Date('2097-12-31T00:00:00.000Z');

afterEach(async () => {
    await prisma.performanceLeaderboard.deleteMany({ where: { date: { in: [date, nextDate, previousYear] } } });
    await prisma.checklistTask.deleteMany({ where: { name: 'Leaderboard test task', planned_at: date } });
    await invalidateLeaderboard(2098);
});

it('stores a daily grade once and invalidates previously cached standings', async () => {
    const [employee] = await pickEmployees(1);
    const id = employee!.id;
    const row = { assigner_id: id, doer_id: id, name: 'Leaderboard test task', planned_at: date };
    await prisma.checklistTask.create({ data: { ...row, completed_at: date } });

    expect(await listLeaderboard(2098)).toEqual([]);
    await run(date);
    expect(await listLeaderboard(2098)).toContainEqual(
        expect.objectContaining({ employee_id: id, points: 10, rank: 1 }),
    );

    await prisma.checklistTask.updateMany({ where: row, data: { completed_at: null } });
    await run(date);
    const scores = await prisma.performanceLeaderboard.findMany({ where: { employee_id: id, date } });
    expect(scores.map(({ points }) => points)).toEqual([10]);
});

it('sums only the selected year, orders ties deterministically, and limits results in SQL', async () => {
    const employees = (await pickEmployees(2)).map(({ id }) => id).sort();
    const [first, second] = employees;
    await prisma.performanceLeaderboard.createMany({
        data: [
            { employee_id: first!, date, points: 3 },
            { employee_id: first!, date: nextDate, points: 6 },
            { employee_id: second!, date, points: 9 },
            { employee_id: second!, date: previousYear, points: 10 },
        ],
    });

    const rows = await findLeaderboard(2098, 1);
    expect(rows.map(({ employee_id, points }) => [employee_id, points])).toEqual([[first, 9n]]);
    expect((await listLeaderboard(2098)).map(({ employee_id, rank, points }) => [employee_id, rank, points])).toEqual([
        [first, 1, 9],
        [second, 2, 9],
    ]);
});
