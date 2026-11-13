import { useEffect, useState } from 'react';
import { useCalendarContext } from 'providers/CalendarProvider';
import { useToastContext } from 'providers/ToastProvider';
import { TimetableService } from 'features/timetables/shared';
import { loadYearCalendar } from './AttendanceCalendar.model';
import type { YearCalendar } from './AttendanceCalendar.model';
import { failureMessage } from 'services/apiClient';

const NOT_READY: YearCalendar & { ready: boolean } = { holidays: [], closures: [], leaves: [], ready: false };

export function useAttendanceCalendar(year: number): Readonly<YearCalendar & { ready: boolean }> {
    const { holidays, closures, leaves } = useCalendarContext();
    const { enqueue } = useToastContext();
    const currentYear = new Date().getFullYear();
    const [loaded, setLoaded] = useState<(YearCalendar & { year: number }) | null>(null);

    useEffect(() => {
        if (year === currentYear) return;
        let stale = false;
        loadYearCalendar(year, TimetableService)
            .then((calendar) => {
                if (!stale) setLoaded({ year, ...calendar });
            })
            .catch((error) => {
                if (!stale) enqueue({ message: failureMessage(error, `Failed to load ${year} calendar`) });
            });
        return () => {
            stale = true;
        };
    }, [year, currentYear, enqueue]);

    if (year === currentYear) return { holidays, closures, leaves, ready: true };
    if (loaded?.year === year) return { ...loaded, ready: true };
    return NOT_READY;
}
