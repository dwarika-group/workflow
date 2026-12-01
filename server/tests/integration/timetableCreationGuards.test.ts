import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { invalidateOffice, invalidateLeave } from 'util/office.util';
import { createLeaves, modifyLeave } from 'modules/timetables/leaves/leaves.service';
import { createClosures, modifyClosure } from 'modules/timetables/closures/closures.service';
import { findAllWeeks, updateWeekRow } from 'modules/timetables/weeks/weeks.model';
import { createTasks, postponeTask } from 'modules/checklists/checklists.service';
import { pickEmployees } from '../fixtures';

const createdLeaveIds: string[] = [];
const createdClosureIds: string[] = [];
const createdTaskIds: string[] = [];
const affectedEmployeeIds = new Set<string>();
let holidayNameId: string | null = null;
let restoreWeekDay: { day: number; status: 'OPEN' | 'HALF_DAY' | 'CLOSED' } | null = null;

afterEach(async () => {
    vi.useRealTimers();
    if (createdTaskIds.length > 0) {
        await prisma.checklistTask.deleteMany({ where: { id: { in: createdTaskIds } } });
        createdTaskIds.length = 0;
    }
    if (createdLeaveIds.length > 0) {
        await prisma.timetableLeave.deleteMany({ where: { id: { in: createdLeaveIds } } });
        createdLeaveIds.length = 0;
    }
    if (createdClosureIds.length > 0) {
        await prisma.timetableClosure.deleteMany({ where: { id: { in: createdClosureIds } } });
        createdClosureIds.length = 0;
    }
    if (holidayNameId) {
        await prisma.timetableHoliday.deleteMany({ where: { name_id: holidayNameId } });
        await prisma.timetableHolidayName.delete({ where: { id: holidayNameId } });
        holidayNameId = null;
    }
    if (restoreWeekDay) {
        await updateWeekRow(restoreWeekDay.day, restoreWeekDay.status);
        restoreWeekDay = null;
    }
    await Promise.all([invalidateOffice(), ...[...affectedEmployeeIds].map(invalidateLeave)]);
    affectedEmployeeIds.clear();
});

const laterOn = (date: Date) => new Date(date.getTime() + 12 * 60 * 60 * 1000);

describe('leave creation is blocked on a fully-closed office date (holiday)', () => {
    it('rejects LEAVE and HALF_DAY on a Closed holiday, but allows ON_DUTY', async () => {
        const [emp] = await pickEmployees(1);
        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test leave-guard holiday ${Date.now()}` },
            select: { id: true, name: true },
        });
        holidayNameId = holidayName.id;
        const date = new Date('2099-12-15T00:00:00.000Z');
        await prisma.timetableHoliday.create({ data: { name_id: holidayName.id, date, status: 'CLOSED' } });
        await invalidateOffice();

        await expect(
            createLeaves([{ employee_id: emp!.id, note: 'leave on a closed holiday', date, status: 'LEAVE' }]),
        ).rejects.toThrow(/office closed on/i);

        await expect(
            createLeaves([{ employee_id: emp!.id, note: 'half day on a closed holiday', date, status: 'HALF_DAY' }]),
        ).rejects.toThrow(/office closed on/i);

        const onDuty = await createLeaves([
            { employee_id: emp!.id, note: 'worked through the holiday', date, status: 'ON_DUTY' },
        ]);
        createdLeaveIds.push(...onDuty.map((l) => l.id));
        expect(onDuty).toHaveLength(1);
        await expect(
            modifyLeave(onDuty[0]!.id, {
                employee_id: emp!.id,
                note: 'Cannot schedule regular leave here',
                date,
                status: 'LEAVE',
            }),
        ).rejects.toThrow(/office closed on/i);
    });

    it('allows a leave on a date with no holiday/week/closure conflict', async () => {
        const [emp] = await pickEmployees(1);
        const date = new Date('2099-11-18T00:00:00.000Z');

        const leaves = await createLeaves([
            { employee_id: emp!.id, note: 'ordinary leave day', date, status: 'LEAVE' },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));
        expect(leaves).toHaveLength(1);
    });
});

describe('closure creation is blocked when a holiday or week-off already covers the date', () => {
    it('rejects a closure on a Closed holiday', async () => {
        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test closure-guard holiday ${Date.now()}` },
            select: { id: true },
        });
        holidayNameId = holidayName.id;
        const date = new Date('2099-12-16T00:00:00.000Z');
        await prisma.timetableHoliday.create({ data: { name_id: holidayName.id, date, status: 'CLOSED' } });
        await invalidateOffice();

        await expect(createClosures([{ note: 'closure on top of a holiday', date, status: 'CLOSED' }])).rejects.toThrow(
            /office already closed on/i,
        );
        const existing = await createClosures([
            {
                note: 'Existing half-day closure',
                date: new Date('2099-12-15T00:00:00.000Z'),
                status: 'HALF_DAY',
            },
        ]);
        createdClosureIds.push(...existing.closures.map(({ id }) => id));
        await expect(
            modifyClosure(existing.closures[0]!.id, {
                note: 'Attempt to move onto a closed holiday',
                date,
                status: 'CLOSED',
            }),
        ).rejects.toThrow(/office already closed on/i);
    });

    it('rejects a closure on a Closed weekly off-day, restores the week afterward', async () => {
        const weeks = await findAllWeeks();
        const original = weeks[0]!;
        restoreWeekDay = { day: original.day, status: original.status };
        await updateWeekRow(original.day, 'CLOSED');
        await invalidateOffice();

        const probe = new Date('2099-12-20T00:00:00.000Z');
        const diff = (original.day - probe.getUTCDay() + 7) % 7;
        probe.setUTCDate(probe.getUTCDate() + diff);

        await expect(
            createClosures([{ note: 'closure on a closed weekday', date: probe, status: 'CLOSED' }]),
        ).rejects.toThrow(/office already closed on/i);
    });

    it('rejects a second closure on the same date even when requests overlap', async () => {
        const date = new Date('2099-11-19T00:00:00.000Z');
        const outcomes = await Promise.allSettled([
            createClosures([{ note: 'first closure on this date', date, status: 'CLOSED' }]),
            createClosures([{ note: 'second closure same date', date: laterOn(date), status: 'HALF_DAY' }]),
        ]);
        for (const outcome of outcomes) {
            if (outcome.status === 'fulfilled') createdClosureIds.push(...outcome.value.closures.map(({ id }) => id));
        }
        expect(createdClosureIds).toHaveLength(1);
        expect(outcomes).toContainEqual(
            expect.objectContaining({
                status: 'rejected',
                reason: expect.objectContaining({ code: 409 }),
            }),
        );
    });
});

it('rejects a second leave for the same employee and date even when requests overlap', async () => {
    const [employee] = await pickEmployees(1);
    const date = new Date('2099-11-18T00:00:00.000Z');
    const common = { employee_id: employee!.id, note: 'leave on the same date', date };
    const outcomes = await Promise.allSettled([
        createLeaves([{ ...common, status: 'HALF_DAY' }]),
        createLeaves([{ ...common, date: laterOn(date), status: 'LEAVE' }]),
    ]);
    for (const outcome of outcomes) {
        if (outcome.status === 'fulfilled') createdLeaveIds.push(...outcome.value.map(({ id }) => id));
    }
    expect(createdLeaveIds).toHaveLength(1);
    expect(outcomes).toContainEqual(
        expect.objectContaining({
            status: 'rejected',
            reason: expect.objectContaining({ code: 409 }),
        }),
    );
});

it('rejects modifications onto an occupied date and leaves both original records intact', async () => {
    const [employee] = await pickEmployees(1);
    const dates = [new Date('2099-11-18T00:00:00.000Z'), new Date('2099-11-19T00:00:00.000Z')];
    const note = 'Date collision test';
    const { closures } = await createClosures(dates.map((date) => ({ date, note, status: 'HALF_DAY' })));
    createdClosureIds.push(...closures.map(({ id }) => id));
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    const leaves = await createLeaves(dates.map((date) => ({ date, note, status: 'ON_DUTY', employee_id })));
    createdLeaveIds.push(...leaves.map(({ id }) => id));

    const date = laterOn(dates[1]!);
    await expect(modifyClosure(closures[0]!.id, { date, note, status: 'CLOSED' })).rejects.toMatchObject({ code: 409 });
    await expect(modifyLeave(leaves[0]!.id, { date, note, status: 'LEAVE', employee_id })).rejects.toMatchObject({
        code: 409,
    });
    await expect(prisma.timetableClosure.findUnique({ where: { id: closures[0]!.id } })).resolves.toMatchObject({
        date: dates[0],
        status: 'HALF_DAY',
    });
    await expect(prisma.timetableLeave.findUnique({ where: { id: leaves[0]!.id } })).resolves.toMatchObject({
        date: dates[0],
        status: 'ON_DUTY',
    });
});

it('blocks creating and postponing Checklist tasks on full leave and closure dates', async () => {
    const today = new Date('2026-11-16T00:00:00.000Z');
    const leaveDay = new Date('2026-11-17T00:00:00.000Z');
    const closureDay = new Date('2026-11-18T00:00:00.000Z');
    const halfDay = new Date('2026-11-19T00:00:00.000Z');
    vi.setSystemTime(today);

    const [employee] = await pickEmployees(1);
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    const task = { name: 'Checklist calendar test', doer_id: employee_id, priority: 'LOW' as const };
    const created = await createTasks(employee_id, [{ ...task, planned_at: today }], true);
    const taskId = created.results[0]!.data.id;
    createdTaskIds.push(taskId);

    const leaves = await createLeaves([{ employee_id, note: 'Full day leave', date: leaveDay, status: 'LEAVE' }]);
    createdLeaveIds.push(...leaves.map(({ id }) => id));
    const { closures } = await createClosures([
        { note: 'Office closed', date: closureDay, status: 'CLOSED' },
        { note: 'Office half day', date: halfDay, status: 'HALF_DAY' },
    ]);
    createdClosureIds.push(...closures.map(({ id }) => id));

    for (const [date, message] of [
        [leaveDay, 'Doer is on leave.'],
        [closureDay, 'Office is closed that day.'],
    ] as const) {
        await expect(createTasks(employee_id, [{ ...task, planned_at: date }], true)).rejects.toMatchObject({
            code: 422,
            message,
        });
        await expect(postponeTask(taskId, employee_id, date)).rejects.toMatchObject({ code: 422, message });
    }

    await expect(postponeTask(taskId, employee_id, halfDay)).resolves.toMatchObject({ planned_at: halfDay });
});

it('allows yesterday but rejects older entries for Checklist tasks, leaves, and closures', async () => {
    vi.setSystemTime(new Date('2026-11-19T06:00:00.000Z'));
    const yesterday = new Date('2026-11-18T00:00:00.000Z');
    const older = new Date('2026-11-17T00:00:00.000Z');
    const [employee] = await pickEmployees(1);
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    const task = { name: 'Backdated completed task', doer_id: employee_id, priority: 'LOW' as const };
    const leave = { employee_id, note: 'Backdated leave', status: 'HALF_DAY' as const };
    const closure = { note: 'Backdated closure', status: 'HALF_DAY' as const };

    await expect(createTasks(employee_id, [{ ...task, planned_at: older }], true)).rejects.toMatchObject({ code: 422 });
    await expect(createLeaves([{ ...leave, date: older }])).rejects.toMatchObject({ code: 422 });
    await expect(createClosures([{ ...closure, date: older }])).rejects.toMatchObject({ code: 422 });

    const { results } = await createTasks(employee_id, [{ ...task, planned_at: laterOn(yesterday) }], true);
    createdTaskIds.push(results[0]!.data.id);
    expect(results[0]!.data).toMatchObject({ planned_at: yesterday, completed_at: yesterday, verified_at: yesterday });
    const leaves = await createLeaves([{ ...leave, date: yesterday }]);
    createdLeaveIds.push(...leaves.map(({ id }) => id));
    const { closures } = await createClosures([{ ...closure, date: yesterday }]);
    createdClosureIds.push(...closures.map(({ id }) => id));
});

it('unlocks only the latest earlier date when yesterday has a closure or leave', async () => {
    vi.setSystemTime(new Date('2026-11-19T06:00:00.000Z'));
    const yesterday = new Date('2026-11-18T00:00:00.000Z');
    const previous = new Date('2026-11-17T00:00:00.000Z');
    const older = new Date('2026-11-16T00:00:00.000Z');
    const [employee] = await pickEmployees(1);
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);

    const leave = { employee_id, note: 'Backdated leave', status: 'LEAVE' as const };
    const firstLeaves = await createLeaves([{ ...leave, date: yesterday }]);
    createdLeaveIds.push(...firstLeaves.map(({ id }) => id));

    const task = { name: 'Backdated completed task', doer_id: employee_id, priority: 'LOW' as const };
    await expect(createTasks(employee_id, [{ ...task, planned_at: laterOn(older) }], true)).rejects.toMatchObject({
        code: 422,
    });
    const { results } = await createTasks(employee_id, [{ ...task, planned_at: laterOn(previous) }], true);
    createdTaskIds.push(results[0]!.data.id);

    const closure = { note: 'Backdated closure', status: 'CLOSED' as const };
    const first = await createClosures([{ ...closure, date: yesterday }]);
    createdClosureIds.push(...first.closures.map(({ id }) => id));
    expect(first.purgedLeaves.map(({ id }) => id)).toEqual(firstLeaves.map(({ id }) => id));
    await expect(createLeaves([{ ...leave, date: older }])).rejects.toMatchObject({ code: 422 });
    await expect(createClosures([{ ...closure, date: older }])).rejects.toMatchObject({ code: 422 });

    const secondLeaves = await createLeaves([{ ...leave, date: previous }]);
    createdLeaveIds.push(...secondLeaves.map(({ id }) => id));
    const second = await createClosures([{ ...closure, date: previous }]);
    createdClosureIds.push(...second.closures.map(({ id }) => id));
    expect(second.purgedLeaves.map(({ id }) => id)).toEqual(secondLeaves.map(({ id }) => id));
});
