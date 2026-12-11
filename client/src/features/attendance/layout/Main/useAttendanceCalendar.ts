import { useMemo } from 'react';
import { useCalendarContext } from 'providers/CalendarProvider';
import { selectYearCalendar } from './AttendanceCalendar.model';

export function useAttendanceCalendar(year: number) {
    const { holidays, closures, leaves, ready } = useCalendarContext();
    return useMemo(
        () => ({ ...selectYearCalendar(year, { holidays, closures, leaves }), ready }),
        [year, holidays, closures, leaves, ready],
    );
}
