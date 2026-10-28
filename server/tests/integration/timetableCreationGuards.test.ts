import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { invalidateOffice } from 'util/office.util';
import { createLeaves } from 'modules/timetables/leaves/leaves.service';
import { createClosures } from 'modules/timetables/closures/closures.service';
import { findAllWeeks, updateWeekRow } from 'modules/timetables/weeks/weeks.model';
import { pickEmployees } from '../fixtures';

const createdLeaveIds: string[] = [];
const createdClosureIds: string[] = [];
let holidayNameId: string | null = null;
let restoreWeekDay: { day: number; status: 'OPEN' | 'HALF_DAY' | 'CLOSED' } | null = null;

afterEach(async () => {
    if (createdLeaveIds.length > 0) {
        await prisma.timetableLeave.deleteMany({ where: { id: { in: createdLeaveIds } } });
        createdLeaveIds.length = 0;
    }
    if (createdClosureIds.length > 0) {
        await prisma.timetableClosure.deleteMany({ where: { id: { in: createdClosureIds } } });
        createdClosureIds.length = 0;
    }
    if (holidayNameId) {
        await prisma.timetableHoliday.deleteMany({ where: { holiday_name_id: holidayNameId } });
        await prisma.timetableHolidayName.delete({ where: { id: holidayNameId } });
        holidayNameId = null;
    }
    if (restoreWeekDay) {
        await updateWeekRow(restoreWeekDay.day, restoreWeekDay.status);
        restoreWeekDay = null;
    }
    await invalidateOffice();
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
        await prisma.timetableHoliday.create({ data: { holiday_name_id: holidayName.id, date, status: 'CLOSED' } });
        await invalidateOffice();

        await expect(
            createLeaves([{ employee_id: emp!.id, note: 'leave on a closed holiday', date, status: 'LEAVE' }]),
        ).rejects.toThrow(/office is closed/i);

        await expect(
            createLeaves([{ employee_id: emp!.id, note: 'half day on a closed holiday', date, status: 'HALF_DAY' }]),
        ).rejects.toThrow(/office is closed/i);

        const onDuty = await createLeaves([
            { employee_id: emp!.id, note: 'worked through the holiday', date, status: 'ON_DUTY' },
        ]);
        createdLeaveIds.push(...onDuty.map((l) => l.id));
        expect(onDuty).toHaveLength(1);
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
        await prisma.timetableHoliday.create({ data: { holiday_name_id: holidayName.id, date, status: 'CLOSED' } });
        await invalidateOffice();

        await expect(createClosures([{ note: 'closure on top of a holiday', date, status: 'CLOSED' }])).rejects.toThrow(
            /office already has/i,
        );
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
        ).rejects.toThrow(/office already has/i);
    });

    it('does not block a closure just because another closure already exists on that date', async () => {
        const date = new Date('2099-11-19T00:00:00.000Z');
        const first = await createClosures([{ note: 'first closure on this date', date, status: 'CLOSED' }]);
        createdClosureIds.push(...first.closures.map((c) => c.id));

        const second = await createClosures([{ note: 'second closure same date', date, status: 'HALF_DAY' }]);
        createdClosureIds.push(...second.closures.map((c) => c.id));
        expect(second.closures).toHaveLength(1);
    });
});
