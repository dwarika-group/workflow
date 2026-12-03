import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { invalidateOffice } from 'util/office.util';
import { createLeaves } from 'modules/timetables/leaves/leaves.service';
import { createClosures as createClosuresAsEmployee } from 'modules/timetables/closures/closures.service';
import { modifyHoliday } from 'modules/timetables/holidays/holidays.service';
import { modifyWeek } from 'modules/timetables/weeks/weeks.service';
import { findAllWeeks } from 'modules/timetables/weeks/weeks.model';
import { pickEmployees } from '../fixtures';

const createClosures = async (items: Parameters<typeof createClosuresAsEmployee>[0]) =>
    createClosuresAsEmployee(items, (await pickEmployees(1))[0]!.id);

const createdLeaveIds: string[] = [];
const createdClosureIds: string[] = [];
let holidayNameId: string | null = null;
let restoreWeekDay: { day: number; status: 'OPEN' | 'HALF_DAY' | 'CLOSED' } | null = null;

beforeEach(() => {
    vi.setSystemTime(new Date('2099-12-01T12:00:00.000Z'));
});

afterEach(async () => {
    vi.useRealTimers();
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
        await modifyWeek(restoreWeekDay.day, restoreWeekDay.status);
        restoreWeekDay = null;
    }
    await invalidateOffice();
});

describe('existing leaves are wiped when the office later closes on that date', () => {
    it('purges a pre-existing leave when a closure is added on the same date', async () => {
        const [emp] = await pickEmployees(1);
        const date = new Date('2099-12-21T00:00:00.000Z');
        const leaves = await createLeaves([
            { employee_id: emp!.id, note: 'pre-existing leave', date, status: 'LEAVE' },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));

        const closureResult = await createClosures([
            { note: 'closure added after the leave existed', date, status: 'CLOSED' },
        ]);
        createdClosureIds.push(...closureResult.closures.map((c) => c.id));

        expect(closureResult.purgedLeaves.map((l) => l.id)).toContain(leaves[0]!.id);
        expect(await prisma.timetableLeave.findUnique({ where: { id: leaves[0]!.id } })).toBeNull();
    });

    it('purges a pre-existing leave when a holiday is later marked Closed on the same date', async () => {
        const [emp] = await pickEmployees(1);
        const date = new Date('2099-12-22T00:00:00.000Z');
        const leaves = await createLeaves([
            { employee_id: emp!.id, note: 'pre-existing leave', date, status: 'LEAVE' },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));

        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test cascade holiday ${Date.now()}` },
            select: { id: true },
        });
        holidayNameId = holidayName.id;
        const holiday = await prisma.timetableHoliday.create({
            data: { name_id: holidayName.id, date, status: 'OPEN' },
            select: { id: true },
        });
        await invalidateOffice();

        const result = await modifyHoliday(holiday.id, 'CLOSED');

        expect(result.purgedLeaves.map((l) => l.id)).toContain(leaves[0]!.id);
        expect(await prisma.timetableLeave.findUnique({ where: { id: leaves[0]!.id } })).toBeNull();
    });

    it('purges a pre-existing leave when a weekday is later marked Closed', async () => {
        const weeks = await findAllWeeks();
        const original = weeks[0]!;
        restoreWeekDay = { day: original.day, status: original.status };
        if (original.status !== 'OPEN') await modifyWeek(original.day, 'OPEN');

        const probe = new Date('2099-12-27T00:00:00.000Z');
        const diff = (original.day - probe.getUTCDay() + 7) % 7;
        probe.setUTCDate(probe.getUTCDate() + diff);

        const [emp] = await pickEmployees(1);
        const leaves = await createLeaves([
            { employee_id: emp!.id, note: 'pre-existing leave on this weekday', date: probe, status: 'LEAVE' },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));

        const result = await modifyWeek(original.day, 'CLOSED');

        expect(result.purgedLeaves.map((l) => l.id)).toContain(leaves[0]!.id);
        expect(await prisma.timetableLeave.findUnique({ where: { id: leaves[0]!.id } })).toBeNull();
    });

    it('keeps an On Duty entry when a weekday is later marked Closed, and still purges a plain leave', async () => {
        const weeks = await findAllWeeks();
        const original = weeks[0]!;
        restoreWeekDay = { day: original.day, status: original.status };
        if (original.status !== 'OPEN') await modifyWeek(original.day, 'OPEN');

        const probe = new Date('2099-12-27T00:00:00.000Z');
        const diff = (original.day - probe.getUTCDay() + 7) % 7;
        probe.setUTCDate(probe.getUTCDate() + diff);

        const [leaveEmp, dutyEmp] = await pickEmployees(2);
        const leaves = await createLeaves([
            { employee_id: leaveEmp!.id, note: 'plain leave on this weekday', date: probe, status: 'LEAVE' },
            { employee_id: dutyEmp!.id, note: 'on duty on this weekday', date: probe, status: 'ON_DUTY' },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));
        const plain = leaves.find((l) => l.status === 'LEAVE')!;
        const onDuty = leaves.find((l) => l.status === 'ON_DUTY')!;

        const result = await modifyWeek(original.day, 'CLOSED');

        expect(result.purgedLeaves.map((l) => l.id)).toContain(plain.id);
        expect(result.purgedLeaves.map((l) => l.id)).not.toContain(onDuty.id);
        expect(await prisma.timetableLeave.findUnique({ where: { id: plain.id } })).toBeNull();
        expect(await prisma.timetableLeave.findUnique({ where: { id: onDuty.id } })).not.toBeNull();
    });
});

describe('existing closures are wiped when a holiday or week-off is later added on that date', () => {
    it('purges full and half leaves and closures when a holiday is marked Closed', async () => {
        const dates = [new Date('2099-12-23T00:00:00.000Z'), new Date('2100-12-23T00:00:00.000Z')];
        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test closure-cascade holiday ${Date.now()}` },
            select: { id: true },
        });
        holidayNameId = holidayName.id;
        const [employee] = await pickEmployees(1);
        const holidays = await Promise.all(
            dates.map(async (date, index) => {
                const closure = await prisma.timetableClosure.create({
                    data: {
                        employee_id: employee!.id,
                        note: 'Pre-existing closure',
                        date,
                        status: index === 0 ? 'CLOSED' : 'HALF_DAY',
                    },
                });
                createdClosureIds.push(closure.id);
                const leave = await prisma.timetableLeave.create({
                    data: {
                        employee_id: employee!.id,
                        note: 'Pre-existing leave',
                        date,
                        status: index === 0 ? 'LEAVE' : 'HALF_DAY',
                    },
                });
                createdLeaveIds.push(leave.id);
                return prisma.timetableHoliday.create({ data: { name_id: holidayName.id, date, status: 'OPEN' } });
            }),
        );
        await invalidateOffice();

        const result = await modifyHoliday(holidays[0]!.id, 'CLOSED');

        expect(result.purgedClosures.map(({ id }) => id)).toEqual(expect.arrayContaining(createdClosureIds));
        expect(result.purgedLeaves.map(({ id }) => id)).toEqual(expect.arrayContaining(createdLeaveIds));
        expect(await prisma.timetableClosure.count({ where: { id: { in: createdClosureIds } } })).toBe(0);
        expect(await prisma.timetableLeave.count({ where: { id: { in: createdLeaveIds } } })).toBe(0);
    });

    it('purges a pre-existing closure when a weekday is later marked Closed', async () => {
        const weeks = await findAllWeeks();
        const original = weeks[1]!;
        restoreWeekDay = { day: original.day, status: original.status };
        if (original.status !== 'OPEN') await modifyWeek(original.day, 'OPEN');

        const probe = new Date('2099-12-28T00:00:00.000Z');
        const diff = (original.day - probe.getUTCDay() + 7) % 7;
        probe.setUTCDate(probe.getUTCDate() + diff);

        const closureResult = await createClosures([
            { note: 'pre-existing closure on this weekday', date: probe, status: 'CLOSED' },
        ]);
        createdClosureIds.push(...closureResult.closures.map((c) => c.id));

        const result = await modifyWeek(original.day, 'CLOSED');

        expect(result.purgedClosures.map((c) => c.id)).toContain(closureResult.closures[0]!.id);
        expect(await prisma.timetableClosure.findUnique({ where: { id: closureResult.closures[0]!.id } })).toBeNull();
    });
});

describe('the creation guard and the cascade purge chain into each other', () => {
    it('a closure that purges an existing leave also blocks any further leave on that date', async () => {
        const [emp] = await pickEmployees(1);
        const date = new Date('2099-12-24T00:00:00.000Z');

        const leaves = await createLeaves([
            { employee_id: emp!.id, note: 'leave while the date is still open', date, status: 'LEAVE' },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));

        const closureResult = await createClosures([{ note: 'closure closes the date', date, status: 'CLOSED' }]);
        createdClosureIds.push(...closureResult.closures.map((c) => c.id));
        expect(closureResult.purgedLeaves.map((l) => l.id)).toContain(leaves[0]!.id);

        await expect(
            createLeaves([{ employee_id: emp!.id, note: 'second attempt, now blocked', date, status: 'LEAVE' }]),
        ).rejects.toThrow(/office closed on/i);
    });

    it('a holiday that purges an existing closure also blocks any further closure on that date', async () => {
        const date = new Date('2099-12-29T00:00:00.000Z');

        const closureResult = await createClosures([
            { note: 'closure while the date is still open', date, status: 'CLOSED' },
        ]);
        createdClosureIds.push(...closureResult.closures.map((c) => c.id));

        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test guard-cascade chain holiday ${Date.now()}` },
            select: { id: true },
        });
        holidayNameId = holidayName.id;
        const holiday = await prisma.timetableHoliday.create({
            data: { name_id: holidayName.id, date, status: 'OPEN' },
            select: { id: true },
        });
        await invalidateOffice();

        const holidayResult = await modifyHoliday(holiday.id, 'CLOSED');
        expect(holidayResult.purgedClosures.map((c) => c.id)).toContain(closureResult.closures[0]!.id);

        await expect(createClosures([{ note: 'second attempt, now blocked', date, status: 'CLOSED' }])).rejects.toThrow(
            /office already closed on/i,
        );
    });
});

describe('cascades only reach today and later', () => {
    const PAST = new Date('2020-06-01T00:00:00.000Z');
    const FUTURE = new Date('2099-12-01T00:00:00.000Z');

    const onWeekday = (from: Date, weekday: number, weeksLater = 0) => {
        const date = new Date(from);
        date.setUTCDate(date.getUTCDate() + ((weekday - date.getUTCDay() + 7) % 7) + weeksLater * 7);
        return date;
    };

    const openWeekday = async () => {
        const original = (await findAllWeeks())[0]!;
        restoreWeekDay = { day: original.day, status: original.status };
        if (original.status !== 'OPEN') await modifyWeek(original.day, 'OPEN');
        return original;
    };

    it('keeps past leaves and closures on a weekday that is later marked Closed, and purges the upcoming ones', async () => {
        const { day } = await openWeekday();
        const [pastEmp, futureEmp] = await pickEmployees(2);
        const pastLeave = await prisma.timetableLeave.create({
            data: {
                employee_id: pastEmp!.id,
                note: 'past leave on this weekday',
                date: onWeekday(PAST, day),
                status: 'LEAVE',
            },
        });
        createdLeaveIds.push(pastLeave.id);
        const leaves = await createLeaves([
            {
                employee_id: futureEmp!.id,
                note: 'upcoming leave on this weekday',
                date: onWeekday(FUTURE, day),
                status: 'LEAVE',
            },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));
        const pastClosure = await prisma.timetableClosure.create({
            data: {
                employee_id: pastEmp!.id,
                note: 'past closure on this weekday',
                date: onWeekday(PAST, day, 1),
                status: 'HALF_DAY',
            },
        });
        createdClosureIds.push(pastClosure.id);
        const created = await createClosures([
            { note: 'upcoming closure on this weekday', date: onWeekday(FUTURE, day, 1), status: 'HALF_DAY' },
        ]);
        createdClosureIds.push(...created.closures.map((c) => c.id));
        const futureLeave = leaves.find((l) => l.employee_id === futureEmp!.id)!;
        const futureClosure = created.closures.find((c) => c.note.startsWith('upcoming'))!;

        const result = await modifyWeek(day, 'CLOSED');

        expect(result.purgedLeaves.map((l) => l.id)).toContain(futureLeave.id);
        expect(result.purgedLeaves.map((l) => l.id)).not.toContain(pastLeave.id);
        expect(result.purgedClosures.map((c) => c.id)).toContain(futureClosure.id);
        expect(result.purgedClosures.map((c) => c.id)).not.toContain(pastClosure.id);
        expect(await prisma.timetableLeave.findUnique({ where: { id: pastLeave.id } })).not.toBeNull();
        expect(await prisma.timetableLeave.findUnique({ where: { id: futureLeave.id } })).toBeNull();
        expect(await prisma.timetableClosure.findUnique({ where: { id: pastClosure.id } })).not.toBeNull();
        expect(await prisma.timetableClosure.findUnique({ where: { id: futureClosure.id } })).toBeNull();
    });

    it('leaves past leaves untouched when a weekday is later marked Half Day, and converts the upcoming ones', async () => {
        const { day } = await openWeekday();
        const [pastEmp, futureEmp] = await pickEmployees(2);
        const pastLeave = await prisma.timetableLeave.create({
            data: {
                employee_id: pastEmp!.id,
                note: 'past leave on this weekday',
                date: onWeekday(PAST, day),
                status: 'LEAVE',
            },
        });
        createdLeaveIds.push(pastLeave.id);
        const leaves = await createLeaves([
            {
                employee_id: futureEmp!.id,
                note: 'upcoming leave on this weekday',
                date: onWeekday(FUTURE, day),
                status: 'LEAVE',
            },
        ]);
        createdLeaveIds.push(...leaves.map((l) => l.id));
        const futureLeave = leaves.find((l) => l.employee_id === futureEmp!.id)!;

        const result = await modifyWeek(day, 'HALF_DAY');

        expect(result.convertedLeaves.map((l) => l.id)).toContain(futureLeave.id);
        expect(result.convertedLeaves.map((l) => l.id)).not.toContain(pastLeave.id);
        expect((await prisma.timetableLeave.findUnique({ where: { id: pastLeave.id } }))!.status).toBe('LEAVE');
        expect((await prisma.timetableLeave.findUnique({ where: { id: futureLeave.id } }))!.status).toBe('HALF_DAY');
    });

    it('purges both leave statuses when yesterday is entered as a full closure', async () => {
        vi.setSystemTime(new Date('2026-11-19T06:00:00.000Z'));
        const [full, half] = await pickEmployees(2);
        const date = new Date('2026-11-18T00:00:00.000Z');
        const leaves = await createLeaves([
            { employee_id: full!.id, note: 'Full day leave', date, status: 'LEAVE' },
            { employee_id: half!.id, note: 'Half day leave', date, status: 'HALF_DAY' },
        ]);
        createdLeaveIds.push(...leaves.map((leave) => leave.id));

        const result = await createClosures([{ note: 'Closure entered for yesterday', date, status: 'CLOSED' }]);
        createdClosureIds.push(...result.closures.map((closure) => closure.id));

        expect(result.purgedLeaves.map((leave) => leave.id)).toEqual(expect.arrayContaining(createdLeaveIds));
        expect(await prisma.timetableLeave.count({ where: { id: { in: createdLeaveIds } } })).toBe(0);
    });
});
