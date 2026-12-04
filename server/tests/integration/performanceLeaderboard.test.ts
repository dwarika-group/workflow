import { afterEach, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { deactivateEmployee, restore } from 'modules/employees/employees.service';
import { run } from 'modules/performance/leaderboard/leaderboard.job';
import {
    findLeaderboard,
    findUnscoredEmployees,
    insertDailyScores,
} from 'modules/performance/leaderboard/leaderboard.model';
import { invalidateLeaderboard, listLeaderboard } from 'modules/performance/leaderboard/leaderboard.service';
import { createEmployee, createScope, pickEmployees } from '../fixtures';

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

it('skips inactive employees and refreshes cached standings when they are deactivated or restored', async () => {
    const scope = createScope();
    const [active] = await pickEmployees(1);
    const top = await createEmployee(scope, 'leaderboard');
    const lastMonth = new Date();
    lastMonth.setUTCDate(lastMonth.getUTCDate() - 30);
    const historicalDate = new Date(lastMonth.toISOString().slice(0, 10));
    try {
        await prisma.employee.update({ where: { id: top.id }, data: { created_at: new Date(0) } });
        await prisma.performanceLeaderboard.createMany({
            data: [
                { employee_id: top.id, date, points: 10 },
                { employee_id: active!.id, date, points: 5 },
            ],
        });
        expect((await listLeaderboard(2098)).map(({ employee_id }) => employee_id)).toEqual([top.id, active!.id]);

        await deactivateEmployee(top.id);
        expect(await findLeaderboard(2098, 1)).toMatchObject([{ employee_id: active!.id }]);
        expect(await listLeaderboard(2098)).toMatchObject([{ employee_id: active!.id, rank: 1 }]);
        expect(await findUnscoredEmployees(historicalDate)).not.toContainEqual({ id: top.id });
        expect(await insertDailyScores([{ employee_id: top.id, date: nextDate, points: 10 }])).toEqual({
            count: 0,
        });

        await restore(top.id);
        expect(await listLeaderboard(2098)).toMatchObject([
            { employee_id: top.id, rank: 1, points: 10 },
            { employee_id: active!.id, rank: 2, points: 5 },
        ]);
    } finally {
        await prisma.performanceLeaderboard.deleteMany({ where: { employee_id: top.id } });
        await scope.cleanup();
    }
});
