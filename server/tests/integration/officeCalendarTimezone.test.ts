import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { createCalendar, invalidateOffice } from 'util/office.util';

let holidayNameId: string | null = null;
afterEach(async () => {
    if (holidayNameId) {
        await prisma.timetableHoliday.deleteMany({ where: { holiday_name_id: holidayNameId } });
        await prisma.timetableHolidayName.delete({ where: { id: holidayNameId } });
        holidayNameId = null;
    }
    await invalidateOffice();
});

describe('office calendar timezone handling (TIMEZONE=Asia/Kolkata, UTC+5:30)', () => {
    it('checks a holiday against the IST calendar date of the instant, not its UTC calendar date', async () => {
        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test office tz holiday ${Date.now()}` },
            select: { id: true, name: true },
        });
        holidayNameId = holidayName.id;
        await prisma.timetableHoliday.create({
            data: { holiday_name_id: holidayName.id, date: new Date('2026-10-06T00:00:00.000Z'), status: 'CLOSED' },
        });
        await invalidateOffice();

        const cal = await createCalendar();

        const earlyMorningIst = new Date('2026-10-06T19:00:00.000Z');
        expect(cal.isOfficeClosed(earlyMorningIst)).toBe(false);

        const midDayIst = new Date('2026-10-06T04:30:00.000Z');
        expect(cal.isOfficeClosed(midDayIst)).toBe(true);
        expect(cal.officeCloseReason(midDayIst)).toContain(holidayName.name);
    });

    it('skips the closed day and lands on the next real IST calendar date, not the day after', async () => {
        const holidayName = await prisma.timetableHolidayName.create({
            data: { name: `Test office tz next-available ${Date.now()}` },
            select: { id: true },
        });
        holidayNameId = holidayName.id;
        await prisma.timetableHoliday.create({
            data: { holiday_name_id: holidayName.id, date: new Date('2026-10-06T00:00:00.000Z'), status: 'CLOSED' },
        });
        await invalidateOffice();

        const cal = await createCalendar();

        const naive = new Date('2026-10-06T04:30:00.000Z');
        const availableFrom = await cal.nextAvailableForAll(naive, []);
        expect(availableFrom).not.toBeNull();
        expect(availableFrom!.toISOString()).toBe('2026-10-07T04:30:00.000Z');
    });
});
