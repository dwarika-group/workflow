import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { useStoredList } from 'hooks/useStoredList';
import type { WeekItem, HolidayItem, ClosureItem, LeaveItem, WeekSchedule, WeekDay } from 'features/timetables/shared';
import { TimetableService } from 'features/timetables/shared';
import { useAuthContext } from 'providers/AuthProvider';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import dayjs, { getPlanningDateRange } from 'utils/dayjs';
import { jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
import { TIMETABLE_STORE, updateTimetable, type TimetableKind } from './CalendarProvider.cache';
import { expandClosedWeekdays, scrapeAll } from './CalendarProvider.model';
import type { ClosureCreatedHandler, LeaveCreatedHandler, CalendarContextValue } from './CalendarProvider.types';

export function useCalendarViewModel(): CalendarContextValue {
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const today = dayjs();
    const { minDate } = getPlanningDateRange(today);
    const maxDate = today.add(2, 'month').endOf('month');
    const minYear = Math.min(2026, minDate.year());
    const maxYear = maxDate.year();

    const employeeIdRef = useRef(employeeId);
    const weeks = useStoredList<WeekItem>(employeeId, TIMETABLE_STORE.week);
    const holidays = useStoredList<HolidayItem>(employeeId, TIMETABLE_STORE.holiday);
    const closures = useStoredList<ClosureItem>(employeeId, TIMETABLE_STORE.closure);
    const leaves = useStoredList<LeaveItem>(employeeId, TIMETABLE_STORE.leave);
    const storedSetter = useCallback(
        <T extends { id: string }>(kind: TimetableKind): Dispatch<SetStateAction<T[]>> =>
            (action) => {
                const owner = employeeIdRef.current;
                if (!owner) return;
                void updateTimetable<T>(owner, kind, (current) =>
                    typeof action === 'function' ? action(current) : action,
                );
            },
        [],
    );
    const setWeeks = useMemo(() => storedSetter<WeekItem>('week'), [storedSetter]);
    const setHolidays = useMemo(() => storedSetter<HolidayItem>('holiday'), [storedSetter]);
    const setClosures = useMemo(() => storedSetter<ClosureItem>('closure'), [storedSetter]);
    const setLeaves = useMemo(() => storedSetter<LeaveItem>('leave'), [storedSetter]);

    const closuresRef = useRef(closures);
    const leavesRef = useRef(leaves);
    const calendarRevision = useRef(0);
    const [loadedOwner, setLoadedOwner] = useState<string | null>(null);
    const ready = employeeId !== null && loadedOwner === employeeId;
    const pendingTempClosureIdsRef = useRef<string[]>([]);
    const pendingTempLeaveIdsRef = useRef<string[]>([]);
    const closureHandlersRef = useRef<Set<ClosureCreatedHandler>>(new Set());
    const leaveHandlersRef = useRef<Set<LeaveCreatedHandler>>(new Set());

    useEffect(() => {
        closuresRef.current = closures;
    }, [closures]);

    useEffect(() => {
        leavesRef.current = leaves;
    }, [leaves]);

    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

    const subscribeClosureCreated = useCallback((handler: ClosureCreatedHandler) => {
        closureHandlersRef.current.add(handler);
        return () => {
            closureHandlersRef.current.delete(handler);
        };
    }, []);

    const subscribeLeaveCreated = useCallback((handler: LeaveCreatedHandler) => {
        leaveHandlersRef.current.add(handler);
        return () => {
            leaveHandlersRef.current.delete(handler);
        };
    }, []);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (!employeeId) return;
        let stale = false;
        let retryTimer: ReturnType<typeof setTimeout>;
        const sync = async () => {
            const revision = calendarRevision.current;
            try {
                const [weeks, holidays, closures, leaves] = await Promise.all([
                    scrapeAll((page) =>
                        TimetableService.getWeeks(page).then((r) => ({
                            items: r.weeks,
                            hasNext: r.pagination.has_next,
                        })),
                    ),
                    scrapeAll((page) =>
                        TimetableService.getHolidays({ page }).then((r) => ({
                            items: r.holidays,
                            hasNext: r.pagination.has_next,
                        })),
                    ),
                    scrapeAll((page) =>
                        TimetableService.getClosures({ page }).then((r) => ({
                            items: r.closures,
                            hasNext: r.pagination.has_next,
                        })),
                    ),
                    scrapeAll((page) =>
                        TimetableService.getLeaves({ page }).then((r) => ({
                            items: r.leaves,
                            hasNext: r.pagination.has_next,
                        })),
                    ),
                ]);
                if (stale) return;
                if (revision !== calendarRevision.current) {
                    retryTimer = setTimeout(sync, 1000);
                    return;
                }
                setWeeks((prev) => replaceByIdStable(prev, weeks, jsonEqual));
                setHolidays((prev) => replaceByIdStable(prev, holidays, jsonEqual));
                setClosures((prev) =>
                    replaceByIdStable(
                        prev,
                        [...prev.filter(({ id }) => id.startsWith('temp_')), ...closures],
                        jsonEqual,
                    ),
                );
                setLeaves((prev) =>
                    replaceByIdStable(prev, [...prev.filter(({ id }) => id.startsWith('temp_')), ...leaves], jsonEqual),
                );
                setLoadedOwner(employeeId);
            } catch {
                if (!stale) retryTimer = setTimeout(sync, 3000);
            }
        };
        void sync();
        return () => {
            stale = true;
            clearTimeout(retryTimer);
        };
    }, [employeeId, reconnectTick, setWeeks, setHolidays, setClosures, setLeaves]);

    useSocketEvents(
        {
            'timetables:closure:create': ({ closure }) => {
                calendarRevision.current++;
                const tempId =
                    pendingTempClosureIdsRef.current.find((id) =>
                        closuresRef.current.some(
                            (c) => c.id === id && c.date === closure.date && closure.employee_id === c.employee_id,
                        ),
                    ) ?? null;
                if (tempId)
                    pendingTempClosureIdsRef.current = pendingTempClosureIdsRef.current.filter((id) => id !== tempId);
                setClosures((prev) => {
                    if (prev.some((c) => c.id === closure.id))
                        return tempId ? prev.filter((c) => c.id !== tempId) : prev;
                    if (tempId && prev.some((c) => c.id === tempId))
                        return prev.map((c) => (c.id === tempId ? closure : c));
                    return [closure, ...prev];
                });
                closureHandlersRef.current.forEach((h) => h(closure, tempId));
            },
            'timetables:closure:modify': ({ closure }) => {
                calendarRevision.current++;
                setClosures((prev) => mergeById(prev, [closure]));
            },
            'timetables:closure:withdraw': ({ id }) => {
                calendarRevision.current++;
                setClosures((prev) => prev.filter((c) => c.id !== id));
            },
            'timetables:leave:create': ({ leave }) => {
                calendarRevision.current++;
                const tempId =
                    pendingTempLeaveIdsRef.current.find((id) =>
                        leavesRef.current.some(
                            (l) =>
                                l.id === id &&
                                l.date === leave.date &&
                                l.employee_id === leave.employee_id &&
                                l.status === leave.status &&
                                l.note === leave.note,
                        ),
                    ) ?? null;
                if (tempId)
                    pendingTempLeaveIdsRef.current = pendingTempLeaveIdsRef.current.filter((id) => id !== tempId);
                setLeaves((prev) => {
                    if (prev.some((l) => l.id === leave.id)) return tempId ? prev.filter((l) => l.id !== tempId) : prev;
                    if (tempId && prev.some((l) => l.id === tempId))
                        return prev.map((l) => (l.id === tempId ? (leave as LeaveItem) : l));
                    return [leave as LeaveItem, ...prev];
                });
                leaveHandlersRef.current.forEach((h) => h(leave as LeaveItem, tempId));
            },
            'timetables:leave:modify': ({ leave }) => {
                calendarRevision.current++;
                setLeaves((prev) => mergeById(prev, [leave]));
            },
            'timetables:leave:withdraw': ({ id }) => {
                calendarRevision.current++;
                setLeaves((prev) => prev.filter((l) => l.id !== id));
            },
            'timetables:week:modify': ({ week }) => {
                calendarRevision.current++;
                const updated = { ...week, day: week.day as WeekDay };
                setWeeks((prev) => mergeById(prev, [updated]));
            },
            'timetables:holiday:modify': ({ holiday }) => {
                if (holiday.date.slice(0, 4) > String(dayjs().year())) return;
                calendarRevision.current++;
                setHolidays((prev) => mergeById(prev, [holiday]));
            },
        },
        [setClosures, setLeaves, setWeeks, setHolidays],
    );

    const closedWeekdays = useMemo(
        () => new Set(weeks.filter((w) => w.status === 'CLOSED').map((w) => w.day)),
        [weeks],
    );

    const weekSchedule = useMemo<WeekSchedule | null>(() => {
        if (weeks.length === 0) return null;
        return weeks.reduce((acc, w) => {
            acc[w.day as WeekDay] = w.status;
            return acc;
        }, {} as WeekSchedule);
    }, [weeks]);

    const closedDates = useMemo(() => {
        const set = new Set(
            Array.from({ length: maxYear - minYear + 1 }, (_, index) => minYear + index).flatMap((selectedYear) => [
                ...expandClosedWeekdays(weeks, selectedYear),
            ]),
        );
        holidays.filter((h) => h.status === 'CLOSED').forEach((h) => set.add(h.date));
        closures.filter((c) => c.status === 'CLOSED').forEach((c) => set.add(c.date));
        return set;
    }, [weeks, holidays, closures, minYear, maxYear]);

    const leaveDates = useMemo(() => {
        const map = new Map<string, Set<string>>();
        leaves
            .filter((l) => l.status === 'LEAVE')
            .forEach((l) => {
                if (!map.has(l.date)) map.set(l.date, new Set());
                map.get(l.date)!.add(l.employee_id);
            });
        return map;
    }, [leaves]);

    return useMemo(
        () => ({
            ready,
            weeks,
            setWeeks,
            holidays,
            setHolidays,
            closures,
            setClosures,
            leaves,
            setLeaves,
            closedDates,
            closedWeekdays,
            weekSchedule,
            leaveDates,
            pendingTempClosureIdsRef,
            pendingTempLeaveIdsRef,
            subscribeClosureCreated,
            subscribeLeaveCreated,
        }),
        [
            ready,
            weeks,
            setWeeks,
            holidays,
            setHolidays,
            closures,
            setClosures,
            leaves,
            setLeaves,
            closedDates,
            closedWeekdays,
            weekSchedule,
            leaveDates,
            pendingTempClosureIdsRef,
            pendingTempLeaveIdsRef,
            subscribeClosureCreated,
            subscribeLeaveCreated,
        ],
    );
}
