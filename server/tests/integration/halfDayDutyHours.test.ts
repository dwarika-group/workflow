import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { dutyHoursToday, loadHalfDays } from 'util/office.util';
import { isWithinWorkingHours, toZonedUTCDay } from 'util/timezone.util';
import { createScope, createEmployee } from '../fixtures';

let scope = createScope();
const closureIds: string[] = [];
const leaveIds: string[] = [];

afterEach(async () => {
    await prisma.timetableClosure.deleteMany({ where: { id: { in: closureIds.splice(0) } } });
    await prisma.timetableLeave.deleteMany({ where: { id: { in: leaveIds.splice(0) } } });
    await scope.cleanup();
    scope = createScope();
});

const farDay = () => new Date(toZonedUTCDay(new Date()).getTime() + 400 * 86400000);

describe('duty hours on a half day', () => {
    it('keeps the full working hours on a normal day', async () => {
        const employee = await createEmployee(scope, 'normal day');
        const halfDays = await loadHalfDays(farDay());
        expect(dutyHoursToday(employee.id, 8, { ...halfDays, officeHalfDay: false })).toBe(8);
    });

    it('uses only the first half of the working hours when the office has a half day', async () => {
        const day = farDay();
        const employee = await createEmployee(scope, 'office half');
        const closure = await prisma.timetableClosure.create({
            data: { employee_id: employee.id, note: 'Half day test', status: 'HALF_DAY', date: day },
            select: { id: true },
        });
        closureIds.push(closure.id);

        const halfDays = await loadHalfDays(day);

        expect(halfDays.officeHalfDay).toBe(true);
        expect(dutyHoursToday(employee.id, 8, halfDays)).toBe(4);
    });

    it('uses only the first half for someone on a half-day leave, and full hours for everyone else', async () => {
        const day = farDay();
        const onHalf = await createEmployee(scope, 'leave half');
        const other = await createEmployee(scope, 'leave other');
        const leave = await prisma.timetableLeave.create({
            data: { employee_id: onHalf.id, note: 'Half day leave test', status: 'HALF_DAY', date: day },
            select: { id: true },
        });
        leaveIds.push(leave.id);

        const halfDays = { ...(await loadHalfDays(day)), officeHalfDay: false };

        expect(dutyHoursToday(onHalf.id, 9, halfDays)).toBe(4.5);
        expect(dutyHoursToday(other.id, 9, halfDays)).toBe(9);
    });

    it('stops reminders after the first half of a 10:00 to 18:00 day', () => {
        const at = (hour: number) => {
            const base = new Date('2026-11-12T06:30:00Z');
            const minutes = new Intl.DateTimeFormat('en-GB', {
                timeZone: process.env.TIMEZONE,
                hour: '2-digit',
                minute: '2-digit',
                hourCycle: 'h23',
            })
                .format(base)
                .split(':')
                .map(Number) as [number, number];
            return new Date(base.getTime() + (hour * 60 - (minutes[0] * 60 + minutes[1])) * 60000);
        };
        expect(isWithinWorkingHours('10:00', 4, at(13))).toBe(true);
        expect(isWithinWorkingHours('10:00', 4, at(15))).toBe(false);
        expect(isWithinWorkingHours('10:00', 8, at(15))).toBe(true);
    });
});
