import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { scanKeys } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import {
    createTasks,
    postponeTask,
    previewRepeatingBackfill,
    updateTaskRemarks,
    withdrawTask,
} from 'modules/checklists/checklists.service';
import { searchUnplanned } from 'modules/checklists/unplanned/unplanned.service';
import { endRepeating, fetchRepeating, searchRepeating } from 'modules/checklists/repeating/repeating.service';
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
        await prisma.checklistTaskRepeating.deleteMany({ where: { id: repeatingId } });
        repeatingId = null;
    }
});

it.each([false, true])('schedules the month end and handles a leap-day closure (%s)', async (closed) => {
    const [employee] = await pickEmployees(1);
    const rule = await prisma.checklistTaskRepeating.create({
        data: {
            doer_id: employee!.id,
            name: 'Monthly month-end task',
            frequency: 'MONTHLY',
            starts_at: new Date('2028-01-31T00:00:00Z'),
            executed_at: new Date('2028-01-30T00:00:00Z'),
        },
        select: { id: true },
    });
    repeatingId = rule.id;
    if (closed) {
        const closure = await prisma.timetableClosure.create({
            data: {
                employee_id: employee!.id,
                note: 'Leap day closed',
                date: new Date('2028-02-29'),
                status: 'CLOSED',
            },
        });
        closureId = closure.id;
        await invalidateOffice();
    }
    for (const date of ['2028-01-31', '2028-02-29', '2028-03-01', '2028-03-31']) {
        vi.setSystemTime(new Date(`${date}T06:00:00Z`));
        await run();
    }

    const tasks = await prisma.checklistTask.findMany({
        where: { repeating_id: rule.id },
        orderBy: { planned_at: 'asc' },
    });
    expect(tasks.map(({ planned_at }) => planned_at.toISOString().slice(0, 10))).toEqual([
        '2028-01-31',
        closed ? '2028-03-01' : '2028-02-29',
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
        data: { doer_id, name, frequency, starts_at: monday, executed_at: new Date('2028-01-30T06:00:00Z') },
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
    expect(await plannedDates()).toEqual([]);

    vi.setSystemTime(new Date('2028-02-01T06:00:00Z'));
    await run();
    expect(await plannedDates()).toEqual([]);

    vi.setSystemTime(new Date('2028-02-02T06:00:00Z'));
    await run();
    expect(await plannedDates()).toEqual(frequency === 'DAILY' ? ['2028-02-02'] : expected);
});

it('requires and creates the entire available daily backfill in one batch', async () => {
    const [employee, otherEmployee] = await pickEmployees(2);
    const doer_id = employee!.id;
    calendarEmployee = doer_id;
    const date = (key: string) => new Date(`${key}T00:00:00Z`);
    const name = 'New backdated daily task';
    const closure = await prisma.timetableClosure.create({
        data: { employee_id: doer_id, note: 'Office closed', date: date('2028-01-31'), status: 'CLOSED' },
    });
    closureId = closure.id;
    const leave = await prisma.timetableLeave.create({
        data: { employee_id: doer_id, note: 'On full leave', date: date('2028-02-01'), status: 'LEAVE' },
    });
    leaveId = leave.id;
    const existing = await prisma.checklistTask.create({
        data: { assigner_id: doer_id, doer_id, name: name.toUpperCase(), planned_at: date('2028-02-02') },
    });
    existingTaskId = existing.id;
    await Promise.all([invalidateOffice(), invalidateLeave(doer_id)]);
    vi.setSystemTime(new Date('2028-02-03T06:00:00Z'));

    const request = { doer_id, name, frequency: 'DAILY', planned_at: date('2028-01-24'), priority: 'LOW' } as const;
    const expected = ['2028-01-24', '2028-01-25', '2028-01-27', '2028-01-28', '2028-02-03'];
    expect(await previewRepeatingBackfill(doer_id, [request])).toEqual([expected]);
    const [previewKey] = await scanKeys(`checklists:backfill:${doer_id}:2028-02-03:*`);
    expect(previewKey).toBeDefined();
    expect(JSON.parse((await redisRecord.get(previewKey!)) ?? 'null')).toEqual([expected]);
    await prisma.timetableClosure.update({ where: { id: closureId }, data: { status: 'HALF_DAY' } });
    expect(await previewRepeatingBackfill(doer_id, [request])).toEqual([expected]);
    await invalidateOffice();
    expect((await previewRepeatingBackfill(doer_id, [request]))[0]).toContain('2028-01-31');
    await prisma.timetableClosure.update({ where: { id: closureId }, data: { status: 'CLOSED' } });
    await invalidateOffice();
    await expect(createTasks(doer_id, [request], false)).rejects.toMatchObject({ code: 422 });
    await expect(
        createTasks(doer_id, [{ ...request, backfill_dates: expected.slice(0, 1) }], false),
    ).rejects.toMatchObject({
        code: 422,
    });
    await expect(
        createTasks(doer_id, [{ ...request, backfill_dates: [...expected, '2028-02-01'] }], false),
    ).rejects.toMatchObject({ code: 422 });
    expect(await prisma.checklistTaskRepeating.count({ where: { doer_id, name } })).toBe(0);

    await expect(
        createTasks(doer_id, [{ ...request, doer_id: otherEmployee!.id, backfill_dates: expected }], true),
    ).rejects.toMatchObject({ code: 403 });
    const result = await createTasks(doer_id, [{ ...request, backfill_dates: expected }], false);
    repeatingId = result.results[0]!.data.id;
    expect(
        await prisma.checklistTask.findMany({ where: { repeating_id: repeatingId }, orderBy: { planned_at: 'asc' } }),
    ).toMatchObject(
        expected.map((day) => ({
            planned_at: date(day),
            completed_at: day < '2028-02-03' ? date(day) : null,
            verified_at: day < '2028-02-03' ? date(day) : null,
        })),
    );

    vi.setSystemTime(new Date('2028-02-04T06:00:00Z'));
    await run();
    expect(await prisma.checklistTask.count({ where: { repeating_id: repeatingId } })).toBe(expected.length + 1);
});

it.each([
    ['2028-02-03', ['2028-01-24', '2028-02-02']],
    ['2028-01-31', ['2028-01-24']],
] as const)('handles a weekly shift when the backfill runs on %s', async (today, dates) => {
    const [employee] = await pickEmployees(1);
    const doer_id = employee!.id;
    calendarEmployee = doer_id;
    const closure = await prisma.timetableClosure.create({
        data: { employee_id: doer_id, note: 'Office closed', date: new Date('2028-01-31'), status: 'CLOSED' },
    });
    closureId = closure.id;
    const leave = await prisma.timetableLeave.create({
        data: { employee_id: doer_id, note: 'On full leave', date: new Date('2028-02-01'), status: 'LEAVE' },
    });
    leaveId = leave.id;
    await Promise.all([invalidateOffice(), invalidateLeave(doer_id)]);
    vi.setSystemTime(new Date(`${today}T06:00:00Z`));

    const request = {
        doer_id,
        name: 'New backdated weekly task',
        frequency: 'WEEKLY',
        planned_at: new Date('2028-01-24'),
        priority: 'LOW',
    } as const;
    expect(await previewRepeatingBackfill(doer_id, [request])).toEqual([dates]);
    const result = await createTasks(doer_id, [{ ...request, backfill_dates: [...dates] }], false);
    repeatingId = result.results[0]!.data.id;

    if (today === '2028-01-31') {
        expect(await prisma.checklistTask.count({ where: { repeating_id: repeatingId } })).toBe(1);
        vi.setSystemTime(new Date('2028-02-01T06:00:00Z'));
        await run();
        expect(await prisma.checklistTask.count({ where: { repeating_id: repeatingId } })).toBe(1);
        vi.setSystemTime(new Date('2028-02-02T06:00:00Z'));
        await run();
    }
    expect(
        await prisma.checklistTask.findFirst({
            where: { repeating_id: repeatingId, planned_at: new Date('2028-02-02') },
        }),
    ).toMatchObject({ completed_at: today === '2028-01-31' ? null : new Date('2028-02-02') });
});

it('does not assign past dates if the nightly job missed earlier runs', async () => {
    const [employee] = await pickEmployees(1);
    const rule = await prisma.checklistTaskRepeating.create({
        data: {
            doer_id: employee!.id,
            name: 'Missed repeating job days',
            frequency: 'DAILY',
            starts_at: new Date('2028-01-24'),
            executed_at: new Date('2028-01-24T06:00:00Z'),
        },
    });
    repeatingId = rule.id;
    vi.setSystemTime(new Date('2028-01-28T06:00:00Z'));
    await run();
    expect(await prisma.checklistTask.findMany({ where: { repeating_id: rule.id } })).toMatchObject([
        { planned_at: new Date('2028-01-28'), completed_at: null },
    ]);
});

it('shares one blueprint remark across cached, completed and future occurrences', async () => {
    const [employee] = await pickEmployees(1);
    const doer_id = employee!.id;
    const firstDay = new Date('2028-02-01');
    const secondDay = new Date('2028-02-02');
    const thirdDay = new Date('2028-02-03');
    const rule = await prisma.checklistTaskRepeating.create({
        data: {
            doer_id,
            name: 'Shared remark task',
            frequency: 'DAILY',
            starts_at: firstDay,
            executed_at: secondDay,
        },
    });
    repeatingId = rule.id;
    const [past, current] = await Promise.all([
        prisma.checklistTask.create({
            data: {
                doer_id,
                assigner_id: doer_id,
                repeating_id: rule.id,
                name: rule.name,
                planned_at: firstDay,
                completed_at: firstDay,
                verified_at: firstDay,
            },
        }),
        prisma.checklistTask.create({
            data: { doer_id, assigner_id: doer_id, repeating_id: rule.id, name: rule.name, planned_at: secondDay },
        }),
    ]);
    existingTaskId = past.id;
    const search = () => searchRepeating(doer_id, rule.name);
    expect((await search()).tasks.map((task) => task.remarks)).toEqual([undefined, undefined]);
    await fetchRepeating(doer_id);

    vi.setSystemTime(new Date('2028-02-03T06:00:00Z'));
    await expect(updateTaskRemarks(past.id, doer_id, 'Shared remark')).resolves.toMatchObject({
        repeating_id: rule.id,
    });
    expect((await fetchRepeating(doer_id)).tasks.find((task) => task.id === current.id)?.remarks).toBe('Shared remark');
    expect((await search()).tasks.map((task) => task.remarks)).toEqual(['Shared remark', 'Shared remark']);
    expect(await prisma.checklistTaskRepeating.findUnique({ where: { id: rule.id } })).toMatchObject({
        remarks: 'Shared remark',
        executed_at: secondDay,
    });
    await expect(postponeTask(current.id, doer_id, thirdDay)).rejects.toMatchObject({ code: 409 });
    await expect(endRepeating(current.id, doer_id)).rejects.toMatchObject({ code: 404 });

    await run();
    expect((await search()).tasks.map((task) => task.remarks)).toEqual([
        'Shared remark',
        'Shared remark',
        'Shared remark',
    ]);
    expect(await prisma.checklistTask.count({ where: { repeating_id: rule.id, remarks: { not: null } } })).toBe(0);
    await withdrawTask(current.id, doer_id);
    expect((await search()).tasks).toHaveLength(2);
    expect(await prisma.checklistTaskRepeating.findUnique({ where: { id: rule.id } })).not.toBeNull();

    const future = await prisma.checklistTask.create({
        data: {
            doer_id,
            assigner_id: doer_id,
            repeating_id: rule.id,
            name: rule.name,
            planned_at: new Date('2028-02-05'),
        },
    });
    vi.setSystemTime(new Date('2028-02-04T06:00:00Z'));
    await endRepeating(rule.id, doer_id);
    expect(await prisma.checklistTask.findUnique({ where: { id: future.id } })).toBeNull();
    expect((await searchUnplanned(doer_id, rule.name)).tasks).toMatchObject([
        { id: past.id, remarks: 'Shared remark', completed_at: firstDay },
    ]);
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
