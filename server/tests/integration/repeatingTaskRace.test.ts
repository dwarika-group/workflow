import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { createTasks } from 'modules/checklists/checklists.service';
import { run } from 'modules/checklists/repeating/repeating.job';
import { createManyTasksForBlueprint } from 'modules/checklists/repeating/repeating.model';
import { invalidateLeave, invalidateOffice } from 'util/office.util';
import { pickEmployees } from '../fixtures';

let repeatingId: string | null = null;
let closureId: string | null = null;
let leaveId: string | null = null;
let existingTaskId: string | null = null;
let calendarEmployee: string | null = null;
afterEach(async () => {
    vi.useRealTimers();
    if (closureId) {
        await prisma.timetableClosure.delete({ where: { id: closureId } });
        await invalidateOffice();
        closureId = null;
    }
    if (leaveId && calendarEmployee) {
        await prisma.timetableLeave.delete({ where: { id: leaveId } });
        await invalidateLeave(calendarEmployee);
        leaveId = null;
        calendarEmployee = null;
    }
    if (existingTaskId) {
        await prisma.checklistTask.delete({ where: { id: existingTaskId } });
        existingTaskId = null;
    }
    if (repeatingId) {
        await prisma.checklistTask.deleteMany({ where: { repeating_id: repeatingId } });
        await prisma.checklistTaskRepeating.delete({ where: { id: repeatingId } });
        repeatingId = null;
    }
});

it('generates a monthly task on leap day and returns to the 31st in March', async () => {
    const [employee] = await pickEmployees(1);
    const rule = await prisma.checklistTaskRepeating.create({
        data: {
            doer_id: employee!.id,
            name: 'Monthly month-end task',
            frequency: 'MONTHLY',
            starts_at: new Date('2028-01-31T00:00:00Z'),
            updated_at: new Date('2028-01-30T00:00:00Z'),
        },
        select: { id: true },
    });
    repeatingId = rule.id;
    vi.setSystemTime(new Date('2028-03-31T06:00:00Z'));

    await run();

    const tasks = await prisma.checklistTask.findMany({
        where: { repeating_id: rule.id },
        orderBy: { planned_at: 'asc' },
    });
    expect(tasks.map(({ planned_at }) => planned_at.toISOString().slice(0, 10))).toEqual([
        '2028-01-31',
        '2028-02-29',
        '2028-03-31',
    ]);
});

it.each([
    ['WEEKLY', false, ['2028-02-02']],
    ['WEEKLY', true, []],
    ['DAILY', false, []],
] as const)('handles a blocked %s occurrence (matching task: %s)', async (frequency, existing, expected) => {
    const [employee] = await pickEmployees(1);
    const doer_id = employee!.id;
    calendarEmployee = doer_id;
    const monday = new Date('2028-01-31T00:00:00Z');
    const tuesday = new Date('2028-02-01T00:00:00Z');
    const wednesday = new Date('2028-02-02T00:00:00Z');
    const name = 'Deferred checklist occurrence';
    const rule = await prisma.checklistTaskRepeating.create({
        data: { doer_id, name, frequency, starts_at: monday, updated_at: new Date('2028-01-30T06:00:00Z') },
    });
    repeatingId = rule.id;
    const closure = await prisma.timetableClosure.create({
        data: { employee_id: doer_id, note: 'Office closed', date: monday, status: 'CLOSED' },
    });
    closureId = closure.id;
    const leave = await prisma.timetableLeave.create({
        data: { employee_id: doer_id, note: 'On full leave', date: tuesday, status: 'LEAVE' },
    });
    leaveId = leave.id;
    await Promise.all([invalidateOffice(), invalidateLeave(doer_id)]);

    if (existing) {
        const task = await prisma.checklistTask.create({
            data: { assigner_id: doer_id, doer_id, name: name.toUpperCase(), planned_at: wednesday },
        });
        existingTaskId = task.id;
    }

    const plannedDates = async () =>
        (await prisma.checklistTask.findMany({ where: { repeating_id: rule.id } })).map(({ planned_at }) =>
            planned_at.toISOString().slice(0, 10),
        );

    vi.setSystemTime(new Date('2028-01-31T06:00:00Z'));
    await run();
    expect(await plannedDates()).toEqual(expected);

    vi.setSystemTime(new Date('2028-02-02T06:00:00Z'));
    await run();
    expect(await plannedDates()).toEqual(frequency === 'DAILY' ? ['2028-02-02'] : expected);
});

it('avoids a duplicate catch-up when creating a backdated daily rule on a closed day', async () => {
    const [employee] = await pickEmployees(1);
    const doer_id = employee!.id;
    const monday = new Date('2028-01-31T00:00:00Z');
    const closure = await prisma.timetableClosure.create({
        data: { employee_id: doer_id, note: 'Office closed', date: monday, status: 'CLOSED' },
    });
    closureId = closure.id;
    await invalidateOffice();
    vi.setSystemTime(new Date('2028-01-31T06:00:00Z'));

    const start = new Date('2028-01-28T00:00:00Z');
    const result = await createTasks(
        doer_id,
        [{ doer_id, name: 'New backdated daily task', frequency: 'DAILY', planned_at: start, priority: 'LOW' }],
        false,
    );
    repeatingId = result.results[0]!.data.id;
    expect(await prisma.checklistTask.findMany({ where: { repeating_id: repeatingId } })).toMatchObject([
        { planned_at: start, completed_at: start },
    ]);

    vi.setSystemTime(new Date('2028-02-01T06:00:00Z'));
    await run();
    expect(await prisma.checklistTask.count({ where: { repeating_id: repeatingId } })).toBe(2);
});

describe('concurrent repeating task spawn', () => {
    it('two concurrent spawns for the same rule+day converge on a single task', async () => {
        const [emp] = await pickEmployees(1);
        const rule = await prisma.checklistTaskRepeating.create({
            data: {
                doer_id: emp!.id,
                name: `Test repeating race ${Date.now()}`,
                frequency: 'DAILY',
                starts_at: new Date(),
            },
            select: { id: true },
        });
        repeatingId = rule.id;

        const plannedAt = new Date('2030-01-01T00:00:00.000Z');
        const data = [
            {
                assigner_id: emp!.id,
                doer_id: emp!.id,
                repeating_id: rule.id,
                name: 'Test repeating race',
                priority: 'LOW' as const,
                planned_at: plannedAt,
            },
        ];

        const results = await Promise.allSettled([
            createManyTasksForBlueprint(data),
            createManyTasksForBlueprint(data),
        ]);
        expect(results.every((r) => r.status === 'fulfilled')).toBe(true);

        const tasks = await prisma.checklistTask.findMany({ where: { repeating_id: rule.id } });
        expect(tasks).toHaveLength(1);
    });
});
