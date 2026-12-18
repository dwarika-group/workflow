import { iCreateClosure } from 'modules/timetables/closures/closures.validation';
import { iCreateLeave } from 'modules/timetables/leaves/leaves.validation';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { invalidateOffice, invalidateLeave } from 'util/office.util';
import { createLeaves, modifyLeave } from 'modules/timetables/leaves/leaves.service';
import {
    createClosures as createClosuresAsEmployee,
    fetchClosures,
    modifyClosure,
} from 'modules/timetables/closures/closures.service';
import { HOLIDAYS_LIST_KEY, HOLIDAY_ITEM_KEY } from 'modules/timetables/holidays/holidays.constants';
import { fetchHolidays, modifyHoliday } from 'modules/timetables/holidays/holidays.service';
import { CLOSURE_ITEM_KEY, CLOSURES_LIST_PATTERN } from 'modules/timetables/closures/closures.constants';
import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { iList, timetableDateSchema, timetableNoteSchema } from 'modules/timetables/timetables.validation';
import { findAllWeeks, updateWeekRow } from 'modules/timetables/weeks/weeks.model';
import { iCreate } from 'modules/checklists/checklists.validation';
import { createTasks, postponeTask } from 'modules/checklists/checklists.service';
import { pickEmployees } from '../fixtures';

const createClosures = async (items: Parameters<typeof createClosuresAsEmployee>[0], employeeId?: string) =>
    createClosuresAsEmployee(items, employeeId ?? (await pickEmployees(1))[0]!.id);

const createdLeaveIds: string[] = [];
const createdClosureIds: string[] = [];
const createdTaskIds: string[] = [];
const affectedEmployeeIds = new Set<string>();
let holidayNameId: string | null = null;
let restoreWeekDay: { day: number; status: 'OPEN' | 'HALF_DAY' | 'CLOSED' } | null = null;

beforeEach(() => {
    vi.setSystemTime(new Date('2099-11-01T12:00:00.000Z'));
});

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
        await Promise.all([
            dropCachedPattern(CLOSURES_LIST_PATTERN),
            dropCached(createdClosureIds.map(CLOSURE_ITEM_KEY)),
        ]);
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

it('rejects invalid calendar dates and notes padded to reach the minimum length', () => {
    expect(timetableDateSchema.safeParse('2027-02-29').success).toBe(false);
    expect(timetableDateSchema.safeParse('2028-02-29').success).toBe(true);
    expect(timetableNoteSchema.safeParse('   Short   ').success).toBe(false);
});

it('returns holidays through the current year and rolls the cached list over at local midnight', async () => {
    vi.setSystemTime(new Date('2099-12-31T18:29:59Z'));
    const name = await prisma.timetableHolidayName.create({ data: { name: 'Holiday year cutoff' } });
    holidayNameId = name.id;
    const rows = await prisma.timetableHoliday.createManyAndReturn({
        data: ['2098-12-31', '2099-12-31', '2100-01-01'].map((date) => ({
            name_id: name.id,
            date: new Date(date),
            status: 'OPEN',
        })),
    });
    const [past, current, future] = rows.sort((a, b) => a.date.getTime() - b.date.getTime());
    if (!past || !current || !future) throw new Error('Could not create test holidays.');

    try {
        const { holidays } = await fetchHolidays();
        expect(holidays).toEqual(expect.arrayContaining([expect.objectContaining({ id: current.id })]));
        expect(holidays.every(({ date }) => date < '2100-01-01')).toBe(true);
        expect((await fetchHolidays(1, 'NEWEST', 2098)).holidays).toEqual(
            expect.arrayContaining([expect.objectContaining({ id: past.id })]),
        );
        expect((await fetchHolidays(1, 'NEWEST', 2100)).holidays).toEqual([]);

        const updated = await modifyHoliday(current.id, 'HALF_DAY');
        expect(updated.holidays.map(({ id }) => id)).toEqual([current.id]);
        expect(await prisma.timetableHoliday.findUnique({ where: { id: future.id } })).toMatchObject({
            status: 'HALF_DAY',
        });

        vi.setSystemTime(new Date('2099-12-31T18:30:00Z'));
        expect((await fetchHolidays()).holidays).toEqual(
            expect.arrayContaining([expect.objectContaining({ id: future.id })]),
        );
    } finally {
        await redis.del(
            HOLIDAYS_LIST_KEY('NEWEST', 2099),
            HOLIDAYS_LIST_KEY('NEWEST', 2099, 2098),
            HOLIDAYS_LIST_KEY('NEWEST', 2100),
            ...[past, current, future].map(({ id }) => HOLIDAY_ITEM_KEY(id)),
        );
    }
});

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
    const leaves = await createLeaves([
        { date: dates[0]!, note, status: 'ON_DUTY', employee_id },
        { date: dates[1]!, note, status: 'HALF_DAY', employee_id },
    ]);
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

it('allows multiple On Duty entries and keeps them alongside half-day leave and office closures', async () => {
    const [employee] = await pickEmployees(1);
    const date = new Date('2099-11-18T00:00:00.000Z');
    const note = 'Timetable status compatibility';
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    const entry = { date, note, employee_id };
    const leaves = await createLeaves([
        { ...entry, status: 'ON_DUTY' },
        { ...entry, status: 'HALF_DAY' },
    ]);
    createdLeaveIds.push(...leaves.map(({ id }) => id));
    await expect(createLeaves([{ ...entry, status: 'LEAVE' }])).rejects.toMatchObject({ code: 409 });
    await expect(createLeaves([{ ...entry, note: 'Another half day note', status: 'HALF_DAY' }])).rejects.toMatchObject(
        {
            code: 409,
        },
    );
    await expect(createLeaves([{ ...entry, note: ` ${note} `, status: 'ON_DUTY' }])).rejects.toMatchObject({
        code: 409,
    });
    const otherDuty = { ...entry, note: 'Second duty assignment', status: 'ON_DUTY' } as const;
    const [second] = await createLeaves([otherDuty]);
    createdLeaveIds.push(second!.id);
    await expect(modifyLeave(second!.id, { ...otherDuty, note })).rejects.toMatchObject({ code: 409 });
    await expect(modifyLeave(second!.id, { ...otherDuty, status: 'HALF_DAY' })).rejects.toMatchObject({ code: 409 });

    const { closures, purgedLeaves, convertedLeaves } = await createClosures([{ date, note, status: 'HALF_DAY' }]);
    createdClosureIds.push(closures[0]!.id);
    expect(purgedLeaves).toEqual([]);
    expect(convertedLeaves).toEqual([]);
    const full = await modifyClosure(closures[0]!.id, { date, note, status: 'CLOSED' });
    expect(full.purgedLeaves.map(({ id }) => id)).toEqual([leaves[1]!.id]);
    expect(await prisma.timetableLeave.count({ where: { date, employee_id, status: 'ON_DUTY' } })).toBe(2);
    const [onDuty] = await createLeaves([{ ...otherDuty, note: 'Worked during closure' }]);
    createdLeaveIds.push(onDuty!.id);
    await expect(createLeaves([{ ...entry, status: 'HALF_DAY' }])).rejects.toMatchObject({ code: 409 });
});

it('accepts the same On Duty note on different dates and rejects a duplicate date in the same batch', async () => {
    const [employee] = await pickEmployees(1);
    const entry = { employee_id: employee!.id, note: 'Batch duty validation', status: 'ON_DUTY' } as const;
    const dates = [new Date('2099-11-18T00:00:00.000Z'), new Date('2099-11-19T00:00:00.000Z')];
    affectedEmployeeIds.add(entry.employee_id);
    const duplicateBatch = [dates[0]!, laterOn(dates[0]!)].map((date) => ({ ...entry, date }));
    await expect(createLeaves(duplicateBatch)).rejects.toMatchObject({ code: 409 });
    await expect(
        prisma.timetableLeave.count({
            where: { employee_id: entry.employee_id, note: entry.note, date: { in: dates } },
        }),
    ).resolves.toBe(0);
    const created = await createLeaves(dates.map((date) => ({ ...entry, date })));
    createdLeaveIds.push(...created.map(({ id }) => id));
    expect(created.map(({ date, note }) => ({ date, note }))).toEqual([
        { date: '2099-11-18', note: entry.note },
        { date: '2099-11-19', note: entry.note },
    ]);
});

it('blocks half-day leave and On Duty after a full leave is entered', async () => {
    const [employee] = await pickEmployees(1);
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    const entry = { date: new Date('2099-11-18T00:00:00.000Z'), note: 'Full day leave conflict', employee_id };
    const [leave] = await createLeaves([{ ...entry, status: 'LEAVE' }]);
    createdLeaveIds.push(leave!.id);
    for (const status of ['HALF_DAY', 'ON_DUTY'] as const) {
        await expect(createLeaves([{ ...entry, status }])).rejects.toMatchObject({ code: 409 });
    }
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

it('allows the full previous, current, and next months for creation and protects past records', async () => {
    vi.setSystemTime(new Date('2026-12-15T06:00:00.000Z'));
    const [employee, doer] = await pickEmployees(2);
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    affectedEmployeeIds.add(doer!.id);
    const task = { name: 'Backdated completed task', doer_id: doer!.id, priority: 'LOW' as const };
    const leave = { employee_id, note: 'Calendar window leave', status: 'HALF_DAY' as const };
    const closure = { note: 'Calendar window closure', status: 'HALF_DAY' as const };

    for (const date of [new Date('2026-10-31T00:00:00Z'), new Date('2027-02-01T00:00:00Z')]) {
        await expect(createTasks(employee_id, [{ ...task, planned_at: laterOn(date) }], true)).rejects.toMatchObject({
            code: 422,
        });
        await expect(createLeaves([{ ...leave, date }])).rejects.toMatchObject({ code: 422 });
        await expect(createClosures([{ ...closure, date }])).rejects.toMatchObject({ code: 422 });
    }

    // The boundary days are Sundays in the seeded schedule. Open them for the range checks.
    const sunday = (await findAllWeeks()).find(({ day }) => day === 0)!;
    restoreWeekDay = { day: sunday.day, status: sunday.status };
    await updateWeekRow(sunday.day, 'OPEN');
    await invalidateOffice();

    const past = new Date('2026-11-01T00:00:00Z');
    const laterPast = new Date('2026-11-04T00:00:00Z');
    const future = new Date('2027-01-31T00:00:00Z');
    const dates = [past, laterPast, future];
    const { results } = await createTasks(
        employee_id,
        [
            { ...task, planned_at: laterOn(past) },
            { ...task, planned_at: laterOn(laterPast) },
            { ...task, name: 'Future self-assigned task', doer_id: employee_id, planned_at: laterOn(future) },
        ],
        true,
    );
    createdTaskIds.push(...results.map(({ data }) => data.id));
    expect(results[0]!.data).toMatchObject({ planned_at: past, completed_at: past, verified_at: past });
    await expect(postponeTask(createdTaskIds[0]!, employee_id, dates[2]!)).rejects.toMatchObject({ code: 409 });

    const leaves = await createLeaves(dates.map((date) => ({ ...leave, date })));
    createdLeaveIds.push(...leaves.map(({ id }) => id));
    expect(leaves).toHaveLength(3);
    await expect(modifyLeave(leaves[0]!.id, { ...leave, date: dates[2]! })).rejects.toMatchObject({ code: 409 });

    const { closures } = await createClosures(dates.map((date) => ({ ...closure, date })));
    createdClosureIds.push(...closures.map(({ id }) => id));
    expect(closures).toHaveLength(3);
    await expect(modifyClosure(closures[0]!.id, { ...closure, date: dates[2]! })).rejects.toMatchObject({ code: 409 });
});

it('preserves closure authorship and rejects occupied or out-of-range dates on edit', async () => {
    vi.setSystemTime(new Date('2026-12-15T06:00:00.000Z'));
    const [employee] = await pickEmployees(1);
    const employee_id = employee!.id;
    affectedEmployeeIds.add(employee_id);
    const date = (day: string) => new Date(`${day}T00:00:00Z`);
    const leave = { employee_id, note: 'Calendar window leave', status: 'LEAVE' as const };
    const closure = { note: 'Calendar window closure', status: 'HALF_DAY' as const };
    const leaves = await createLeaves(['2026-12-16', '2026-12-17'].map((day) => ({ ...leave, date: date(day) })));
    createdLeaveIds.push(...leaves.map(({ id }) => id));
    const { closures } = await createClosures(
        ['2026-12-18', '2026-12-21', '2027-01-05'].map((day) => ({ ...closure, date: date(day) })),
        employee_id,
    );
    createdClosureIds.push(...closures.map(({ id }) => id));
    expect(closures[0]?.employee_id).toBe(employee_id);
    const { closures: listed } = await fetchClosures(1, 'NEWEST');
    expect(listed).toEqual(expect.arrayContaining(closures));
    expect(iList.schema.parse({ year: 'Throughout' })).toEqual({ page: 1, order: 'NEWEST', year: undefined });
    expect((await fetchClosures(1, 'NEWEST', 2026)).closures.map(({ id }) => id)).not.toContain(closures[2]!.id);
    expect(listed.findIndex(({ id }) => id === closures[2]!.id)).toBeLessThan(
        listed.findIndex(({ id }) => id === closures[0]!.id),
    );

    for (const [day, code] of [
        ['2026-12-14', 409],
        ['2027-02-01', 422],
    ] as const) {
        await expect(modifyLeave(leaves[0]!.id, { ...leave, date: date(day) })).rejects.toMatchObject({ code });
        await expect(modifyClosure(closures[0]!.id, { ...closure, date: date(day) })).rejects.toMatchObject({ code });
    }
    await expect(modifyLeave(leaves[0]!.id, { ...leave, date: date('2026-12-17') })).rejects.toMatchObject({
        code: 409,
    });
    await expect(modifyClosure(closures[0]!.id, { ...closure, date: date('2026-12-21') })).rejects.toMatchObject({
        code: 409,
    });
    await expect(modifyClosure(closures[0]!.id, { ...closure, date: date('2026-12-22') })).resolves.toMatchObject({
        closure: { employee_id, date: '2026-12-22' },
    });
});

it('rejects invalid Checklist date inputs and names padded to meet the minimum', () => {
    const row = { doer_id: 'c000000000000000000000000', name: 'Calendar validation', planned_at: '2028-02-29' };
    expect(iCreate.schema.safeParse([row]).success).toBe(true);
    expect(iCreate.schema.safeParse([{ ...row, planned_at: '2027-02-29' }]).success).toBe(false);
    expect(iCreate.schema.safeParse([{ ...row, name: '    Short    ' }]).success).toBe(false);
});

it('rejects duplicate Checklist names for a doer and date while allowing distinct tasks on that date', async () => {
    const [employee] = await pickEmployees(1);
    const doer_id = employee!.id;
    const first = new Date('2099-11-18T12:00:00Z');
    const second = new Date('2099-11-19T12:00:00Z');
    const task = { name: 'Checklist duplicate test', doer_id, planned_at: first, priority: 'LOW' as const };
    const outcomes = await Promise.allSettled([
        createTasks(doer_id, [task], false),
        createTasks(doer_id, [{ ...task, name: task.name.toUpperCase() }], false),
    ]);
    for (const outcome of outcomes) {
        if (outcome.status === 'fulfilled') createdTaskIds.push(...outcome.value.results.map(({ data }) => data.id));
    }
    expect(createdTaskIds).toHaveLength(1);
    expect(outcomes).toContainEqual(
        expect.objectContaining({ status: 'rejected', reason: expect.objectContaining({ code: 409 }) }),
    );

    const other = await createTasks(
        doer_id,
        [
            { ...task, name: 'A different Checklist task' },
            { ...task, planned_at: second },
        ],
        false,
    );
    createdTaskIds.push(...other.results.map(({ data }) => data.id));
    expect(other.results).toHaveLength(2);

    vi.setSystemTime(new Date('2099-11-17T12:00:00Z'));
    await expect(postponeTask(createdTaskIds[0]!, doer_id, second)).rejects.toMatchObject({ code: 409 });
});

it('accepts 30 dates and rejects 31 in both create request schemas', () => {
    const rows = Array.from({ length: 31 }, (_, index) => ({
        date: `2026-12-${String(index + 1).padStart(2, '0')}`,
        note: 'Timetable request',
    }));
    const closures = rows.map((row) => ({ ...row, status: 'CLOSED', employee_id: 'c123456789012345678901234' }));
    const leaves = rows.map((row) => ({ ...row, status: 'LEAVE', employee_id: 'c123456789012345678901234' }));
    for (const [schema, items] of [
        [iCreateClosure.schema, closures],
        [iCreateLeave.schema, leaves],
    ] as const) {
        expect(schema.safeParse(items.slice(0, 30)).success).toBe(true);
        expect(schema.safeParse(items).success).toBe(false);
    }
});
