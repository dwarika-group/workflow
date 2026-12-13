import { afterEach, expect, it, vi } from 'vitest';
import dayjs from 'utils/dayjs';
import { getEmployeeAvailability } from 'providers/EmployeeProvider/EmployeeProvider.model';

afterEach(() => vi.useRealTimers());

it('checks duty hours, full leave and full office closure using the shared timetable', () => {
    vi.useFakeTimers();
    const day = dayjs('2026-12-14T03:00:00');
    vi.setSystemTime(day.toDate());
    const employee = { id: 'employee', start_time: '09:00', working_hours: 8 };
    const dateKey = day.format('YYYY-MM-DD');
    const calendar = {
        closedWeekdays: new Set<number>(),
        closedDates: new Set<string>(),
        leaveDates: new Map<string, Set<string>>(),
    };

    expect(getEmployeeAvailability(calendar, day, employee)).toMatchObject({ offDuty: true, unavailable: true });
    expect(getEmployeeAvailability(calendar, day, employee, true)).toMatchObject({
        offDuty: false,
        unavailable: false,
    });
    calendar.leaveDates.set(dateKey, new Set([employee.id]));
    expect(getEmployeeAvailability(calendar, day, employee, true)).toMatchObject({ onLeave: true, unavailable: true });

    calendar.leaveDates.clear();
    calendar.closedDates.add(dateKey);
    expect(getEmployeeAvailability(calendar, day, employee, true)).toMatchObject({
        officeClosed: true,
        unavailable: true,
    });
    calendar.closedDates.clear();
    calendar.closedWeekdays.add(day.day());
    expect(getEmployeeAvailability(calendar, day, employee, true)).toMatchObject({
        officeClosed: true,
        unavailable: true,
    });
});
