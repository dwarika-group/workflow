import zonedDayjs from 'utils/dayjs';

export interface OfficeCalendarInput {
    closedWeekdays: Set<number>;
    closedDates: Set<string>;
    leaveDates: Map<string, Set<string>>;
}

const zonedDateKey = (date: Date): string => zonedDayjs(date).format('YYYY-MM-DD');

export const isOfficeClosed = (cal: OfficeCalendarInput, date: Date): boolean =>
    cal.closedWeekdays.has(zonedDayjs(date).day()) || cal.closedDates.has(zonedDateKey(date));

export const isOnLeave = (cal: OfficeCalendarInput, employeeId: string, date: Date): boolean =>
    cal.leaveDates.get(zonedDateKey(date))?.has(employeeId) ?? false;

export const nextAvailableForAll = (cal: OfficeCalendarInput, from: Date, employeeIds: string[]): Date | null => {
    const d = new Date(from);
    for (let i = 0; i < 365; i++) {
        if (!isOfficeClosed(cal, d) && !employeeIds.some((id) => isOnLeave(cal, id, d))) {
            return new Date(d);
        }
        d.setUTCDate(d.getUTCDate() + 1);
    }
    return null;
};

export const zonedDateAtMinutes = (dateOnly: Date, minutesSinceMidnight: number): Date =>
    zonedDayjs(dateOnly).startOf('day').add(minutesSinceMidnight, 'minute').toDate();

export const getZonedMinutesSinceMidnight = (date: Date): number => {
    const d = zonedDayjs(date);
    return d.hour() * 60 + d.minute();
};
