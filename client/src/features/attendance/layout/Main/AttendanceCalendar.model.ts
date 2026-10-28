import { scrapeAll } from 'providers/CalendarProvider/CalendarProvider.model';
import type { ClosureItem, HolidayItem, LeaveItem, TimetableService } from 'features/timetables/shared';

export interface YearCalendar {
    holidays: HolidayItem[];
    closures: ClosureItem[];
    leaves: LeaveItem[];
}

type YearCalendarSource = Pick<typeof TimetableService, 'getHolidays' | 'getClosures' | 'getLeaves'>;

export async function loadYearCalendar(year: number, source: YearCalendarSource): Promise<YearCalendar> {
    const [holidays, closures, leaves] = await Promise.all([
        scrapeAll((page) =>
            source.getHolidays({ page, year }).then((r) => ({ items: r.holidays, hasNext: r.pagination.has_next })),
        ),
        scrapeAll((page) =>
            source.getClosures({ page, year }).then((r) => ({ items: r.closures, hasNext: r.pagination.has_next })),
        ),
        scrapeAll((page) =>
            source.getLeaves({ page, year }).then((r) => ({ items: r.leaves, hasNext: r.pagination.has_next })),
        ),
    ]);
    return { holidays, closures, leaves };
}
