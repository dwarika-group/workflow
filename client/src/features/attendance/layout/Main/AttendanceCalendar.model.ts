import type { ClosureItem, HolidayItem, LeaveItem } from 'features/timetables/shared';

export interface YearCalendar {
    holidays: HolidayItem[];
    closures: ClosureItem[];
    leaves: LeaveItem[];
}

export function selectYearCalendar(year: number, { holidays, closures, leaves }: YearCalendar): YearCalendar {
    const isInYear = ({ date }: { date: string }) => date.startsWith(`${year}-`);
    return {
        holidays: holidays.filter(isInYear),
        closures: closures.filter(isInYear),
        leaves: leaves.filter(isInYear),
    };
}
