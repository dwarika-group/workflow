import { useState, useMemo, useRef, useCallback, useEffect, startTransition } from 'react';
import type { WeekItem, HolidayItem, ClosureItem, LeaveItem, WeekSchedule, WeekDay } from 'features/timetables/shared';
import { TimetableService } from 'features/timetables/shared';
import { useAuthContext } from 'providers/AuthProvider';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import dayjs, { getPlanningDateRange } from 'utils/dayjs';
import { jsonEqual, replaceByIdStable } from 'utils/pagination';
import {
    getCachedTimetable,
    cacheTimetableItem,
    removeCachedTimetableItem,
    reconcileCachedTimetable,
    cacheTimetableItems,
} from './CalendarProvider.cache';
import { expandClosedWeekdays, scrapeAll } from './CalendarProvider.model';
import type { ClosureCreatedHandler, LeaveCreatedHandler, CalendarContextValue } from './CalendarProvider.types';

export function useCalendarViewModel(): CalendarContextValue {
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const today = dayjs();
    const year = today.year();
    const { minDate } = getPlanningDateRange(today);
    const maxDate = today.add(2, 'month').endOf('month');
    const rangeEnd = maxDate.format('YYYY-MM-DD');
    const minYear = Math.min(2026, minDate.year());
    const maxYear = maxDate.year();
    const rangeStart = `${minYear}-01-01`;

    const [weeks, setWeeks] = useState<WeekItem[]>([]);
    const [holidays, setHolidays] = useState<HolidayItem[]>([]);
    const [closures, setClosures] = useState<ClosureItem[]>([]);
    const [leaves, setLeaves] = useState<LeaveItem[]>([]);

    const weeksRef = useRef(weeks);
    const holidaysRef = useRef(holidays);
    const closuresRef = useRef(closures);
    const leavesRef = useRef(leaves);
    const employeeIdRef = useRef(employeeId);
    const hasFreshDataRef = useRef(false);
    const pendingTempClosureIdsRef = useRef<string[]>([]);
    const pendingTempLeaveIdsRef = useRef<string[]>([]);
    const closureHandlersRef = useRef<Set<ClosureCreatedHandler>>(new Set());
    const leaveHandlersRef = useRef<Set<LeaveCreatedHandler>>(new Set());

    useEffect(() => {
        weeksRef.current = weeks;
    }, [weeks]);

    useEffect(() => {
        holidaysRef.current = holidays;
    }, [holidays]);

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

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        void Promise.all([
            getCachedTimetable<WeekItem>(employeeId, 'week'),
            getCachedTimetable<HolidayItem>(employeeId, 'holiday'),
            getCachedTimetable<ClosureItem>(employeeId, 'closure'),
            getCachedTimetable<LeaveItem>(employeeId, 'leave'),
        ]).then(([cachedWeeks, cachedHolidays, cachedClosures, cachedLeaves]) => {
            if (cancelled || hasFreshDataRef.current) return;
            startTransition(() => {
                if (cachedWeeks.length > 0) setWeeks(cachedWeeks);
                if (cachedHolidays.length > 0) setHolidays(cachedHolidays);
                if (cachedClosures.length > 0) setClosures(cachedClosures);
                if (cachedLeaves.length > 0) setLeaves(cachedLeaves);
            });
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (!user) {
            hasFreshDataRef.current = false;
            setWeeks([]);
            setHolidays([]);
            setClosures([]);
            setLeaves([]);
            return;
        }
        let stale = false;
        const loadDated = <T extends HolidayItem | ClosureItem | LeaveItem>(
            kind: 'holiday' | 'closure' | 'leave',
            fetch: (page: number, selectedYear: number) => Promise<{ items: T[]; hasNext: boolean }>,
        ) =>
            Promise.all(
                Array.from({ length: maxYear - minYear + 1 }, (_, index) => minYear + index).map(
                    async (selectedYear) => {
                        const items = await scrapeAll((page) => fetch(page, selectedYear));
                        if (selectedYear === year) {
                            if (!stale) void reconcileCachedTimetable(user.id, kind, items, year);
                            return items;
                        }
                        const inRange = items.filter(({ date }) => date >= rangeStart && date <= rangeEnd);
                        if (!stale) void cacheTimetableItems(user.id, kind, inRange);
                        return inRange;
                    },
                ),
            ).then((lists) => lists.flat());

        void Promise.all([
            scrapeAll((p) =>
                TimetableService.getWeeks(p).then((r) => ({
                    items: r.weeks,
                    hasNext: r.pagination.has_next,
                })),
            ).then((data) => {
                if (stale) return;
                hasFreshDataRef.current = true;
                startTransition(() => setWeeks((prev) => replaceByIdStable(prev, data, jsonEqual)));
                void reconcileCachedTimetable(user.id, 'week', data);
            }),
            loadDated('holiday', (page, selectedYear) =>
                TimetableService.getHolidays({ page, year: selectedYear }).then((r) => ({
                    items: r.holidays,
                    hasNext: r.pagination.has_next,
                })),
            ).then((data) => {
                if (stale) return;
                hasFreshDataRef.current = true;
                startTransition(() => setHolidays((prev) => replaceByIdStable(prev, data, jsonEqual)));
            }),
            loadDated('closure', (page, selectedYear) =>
                TimetableService.getClosures({ page, year: selectedYear }).then((r) => ({
                    items: r.closures,
                    hasNext: r.pagination.has_next,
                })),
            ).then((data) => {
                if (stale) return;
                hasFreshDataRef.current = true;
                startTransition(() => setClosures((prev) => replaceByIdStable(prev, data, jsonEqual)));
            }),
            loadDated('leave', (page, selectedYear) =>
                TimetableService.getLeaves({ page, year: selectedYear }).then((r) => ({
                    items: r.leaves,
                    hasNext: r.pagination.has_next,
                })),
            ).then((data) => {
                if (stale) return;
                hasFreshDataRef.current = true;
                startTransition(() => setLeaves((prev) => replaceByIdStable(prev, data, jsonEqual)));
            }),
        ]);
        return () => {
            stale = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, reconnectTick, year, minYear, maxYear, rangeStart, rangeEnd]);

    useSocketEvents(
        {
            'timetables:closure:create': ({ closure }) => {
                const tempId =
                    pendingTempClosureIdsRef.current.find((id) =>
                        closuresRef.current.some(
                            (c) =>
                                c.id === id &&
                                c.date === closure.date &&
                                (!closure.employee_id || closure.employee_id === c.employee_id),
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
                if (employeeIdRef.current) void cacheTimetableItem(employeeIdRef.current, 'closure', closure);
            },
            'timetables:closure:modify': ({ closure }) => {
                setClosures((prev) => prev.map((c) => (c.id === closure.id ? closure : c)));
                if (employeeIdRef.current) void cacheTimetableItem(employeeIdRef.current, 'closure', closure);
            },
            'timetables:closure:withdraw': ({ id }) => {
                setClosures((prev) => prev.filter((c) => c.id !== id));
                if (employeeIdRef.current) void removeCachedTimetableItem(employeeIdRef.current, 'closure', id);
            },
            'timetables:leave:create': ({ leave }) => {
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
                if (employeeIdRef.current) void cacheTimetableItem(employeeIdRef.current, 'leave', leave as LeaveItem);
            },
            'timetables:leave:modify': ({ leave }) => {
                setLeaves((prev) => prev.map((l) => (l.id === leave.id ? (leave as LeaveItem) : l)));
                if (employeeIdRef.current) void cacheTimetableItem(employeeIdRef.current, 'leave', leave as LeaveItem);
            },
            'timetables:leave:withdraw': ({ id }) => {
                setLeaves((prev) => prev.filter((l) => l.id !== id));
                if (employeeIdRef.current) void removeCachedTimetableItem(employeeIdRef.current, 'leave', id);
            },
            'timetables:week:modify': ({ week }) => {
                const existing = weeksRef.current.find((w) => w.day === week.day);
                const updated = existing ? { ...existing, status: week.status } : null;
                setWeeks((prev) => prev.map((w) => (w.day === week.day ? { ...w, status: week.status } : w)));
                if (updated && employeeIdRef.current) void cacheTimetableItem(employeeIdRef.current, 'week', updated);
            },
            'timetables:holiday:modify': ({ holiday }) => {
                const existing = holidaysRef.current.find((h) => h.id === holiday.id);
                const updated = existing ? { ...existing, status: holiday.status } : null;
                setHolidays((prev) => prev.map((h) => (h.id === holiday.id ? { ...h, status: holiday.status } : h)));
                if (updated && employeeIdRef.current)
                    void cacheTimetableItem(employeeIdRef.current, 'holiday', updated);
            },
        },
        [],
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
