import { useState, useEffect, useMemo, useCallback, useRef, startTransition } from 'react';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useIdSet } from 'hooks/useIdSet';
import dayjs from 'utils/dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import type { PlaceholderConfig } from 'providers/LayoutProvider';
import { TimetableService } from 'features/timetables/shared/service/TimetableService';
import { useContentDialogServerErrors } from 'components';
import { useCalendarContext } from 'providers/CalendarProvider';
import socket from 'services/socketClient';
import type { OfficeDialogFormData } from 'features/timetables/office/dialog';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import type {
    WeekDay,
    DayStatus,
    ClosureItem,
    LeaveItem,
    CustomTimetable,
    EmployeeLeave,
} from 'features/timetables/shared/utility/types';
import { readTabId } from 'utils/tabs';
import { TABS, WEEK_DAY_LABELS, toClosureDialogData, toLeaveDialogData } from './TimetableLayout.model';
import type { ClosureDialogView, LeaveDialogView } from './TimetableLayout.types';

export function useTimetableLayoutViewModel() {
    const { enqueue } = useToastContext();
    const { page } = useNavigationContext();
    const appBar = useAppBar('TIMETABLES');
    const { query, filters, register, setEnabled, setHintText, setHistorySource } = appBar.search;
    const { setFakeBusy } = appBar;
    const { employees: employeeRecords, getEmployeeById } = useEmployeeContext();
    const { canWrite, writeLocked } = useModuleMode('TIMETABLES');

    const {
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
        pendingTempClosureIdsRef,
        pendingTempLeaveIdsRef,
        subscribeClosureCreated,
        subscribeLeaveCreated,
    } = useCalendarContext();

    const pendingClosureAdd = useIdSet();
    const pendingLeaveAdd = useIdSet();

    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.timetable, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.timetable, id);
    };
    const activeTabConfig = TABS.find((t) => t.id === tab)!;

    if (page === 'TIMETABLES')
        register({
            searchEnabled: true,
            filtersEnabled: tab !== 'WEEKS',
            yearDisabled: true,
            hint: activeTabConfig.hint,
        });
    const [customDialogOpen, setCustomDialogOpen] = useState(false);
    const [customDialogInitialData, setCustomDialogInitialData] = useState<OfficeDialogFormData | undefined>(undefined);
    const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
    const [leaveDialogInitialData, setLeaveDialogInitialData] = useState<LeaveFormData | undefined>(undefined);
    const closureServerErrors = useContentDialogServerErrors();
    const leaveServerErrors = useContentDialogServerErrors();

    const [weekModifyDay, setWeekModifyDay] = useState<WeekDay | null>(null);
    const [holidayModifyId, setHolidayModifyId] = useState<string | null>(null);
    const pendingWeek = useIdSet();
    const pendingHoliday = useIdSet();
    const [weekForceEnable, setWeekForceEnable] = useState(false);
    const [holidayForceEnable, setHolidayForceEnable] = useState(false);

    const [closureModifyId, setClosureModifyId] = useState<string | null>(null);
    const [leaveModifyId, setLeaveModifyId] = useState<string | null>(null);
    const [closureForceEnable, setClosureForceEnable] = useState(false);
    const [leaveForceEnable, setLeaveForceEnable] = useState(false);

    useEffect(() => {
        if (page !== 'TIMETABLES') return;
        setEnabled(tab !== 'WEEKS' ? { filter: { year: false } } : { filter: false });
        setHintText(activeTabConfig.hint);
        setHistorySource(tab);
        return () => setHistorySource(null);
    }, [page, tab, activeTabConfig, setEnabled, setHintText, setHistorySource]);

    const isFirstQueryRef = useRef(true);
    useEffect(() => {
        if (isFirstQueryRef.current) {
            isFirstQueryRef.current = false;
            return;
        }
        setFakeBusy();
    }, [query, setFakeBusy]);

    const hasOpenedRef = useRef(false);
    useEffect(() => {
        if (page !== 'TIMETABLES' || hasOpenedRef.current) return;
        hasOpenedRef.current = true;
        setFakeBusy();
    }, [page, setFakeBusy]);

    useEffect(() => {
        return subscribeClosureCreated((_closure, tempId) => {
            if (!tempId) return;
            pendingClosureAdd.remove(tempId);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [subscribeClosureCreated]);

    useEffect(() => {
        return subscribeLeaveCreated((_leave, tempId) => {
            if (!tempId) return;
            pendingLeaveAdd.remove(tempId);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [subscribeLeaveCreated]);

    const filteredDayCount = useMemo(() => {
        const q = query.trim().toLowerCase();
        return q ? WEEK_DAY_LABELS.filter((d) => d.toLowerCase().includes(q)).length : 7;
    }, [query]);

    const filteredHolidays = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = q
            ? holidays.filter(
                  (h) =>
                      h.name.toLowerCase().includes(q) || dayjs(h.date).format('MMMM YYYY').toLowerCase().includes(q),
              )
            : [...holidays];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [holidays, query, filters.order]);

    const filteredClosures = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = q
            ? closures.filter(
                  (c) =>
                      c.note.toLowerCase().includes(q) || dayjs(c.date).format('MMMM YYYY').toLowerCase().includes(q),
              )
            : [...closures];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [closures, query, filters.order]);

    const filteredLeaves = useMemo(() => {
        const q = query.trim().toLowerCase();
        const filtered = q
            ? leaves.filter((l) => {
                  const employee = getEmployeeById(l.employee_id);
                  return (
                      l.note.toLowerCase().includes(q) ||
                      (employee?.name ?? '').toLowerCase().includes(q) ||
                      (employee?.designation ?? '').toLowerCase().includes(q) ||
                      (employee?.department ?? '').toLowerCase().includes(q) ||
                      dayjs(l.date).format('MMMM YYYY').toLowerCase().includes(q)
                  );
              })
            : [...leaves];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [leaves, query, filters.order, getEmployeeById]);

    const handleModifyHoliday = useCallback((id: string) => {
        setHolidayModifyId(id);
        setHolidayForceEnable(false);
    }, []);

    const handleUpdateHoliday = (status: DayStatus) => {
        if (!holidayModifyId) return;
        const id = holidayModifyId;
        setHolidayModifyId(null);
        const prevStatus = holidays.find((h) => h.id === id)?.status;
        if (!prevStatus) return;
        setHolidays((prev) => prev.map((h) => (h.id === id ? { ...h, status } : h)));
        pendingHoliday.add(id);
        enqueue({
            message: 'Holiday will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    const {
                        holidays: updated,
                        purgedLeaves,
                        convertedLeaves,
                        purgedClosures,
                    } = await TimetableService.updateHoliday(id, status);
                    updated.forEach((holiday) => socket.emitLocal('timetables:holiday:modify', { holiday }));
                    purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                    convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                    purgedClosures.forEach((closure) =>
                        socket.emitLocal('timetables:closure:withdraw', { id: closure.id }),
                    );
                } catch (e) {
                    setHolidays((prev) => prev.map((h) => (h.id === id ? { ...h, status: prevStatus } : h)));
                    enqueue({ message: 'Failed to update holiday', immediate: true });
                    throw e;
                } finally {
                    pendingHoliday.remove(id);
                }
            },
            onUndo: () => {
                setHolidays((prev) => prev.map((h) => (h.id === id ? { ...h, status: prevStatus } : h)));
                pendingHoliday.remove(id);
            },
            restore: () => {
                setHolidayModifyId(id);
                setHolidayForceEnable(true);
            },
        });
    };

    const handleModifyWeek = useCallback((day: WeekDay) => {
        setWeekModifyDay(day);
        setWeekForceEnable(false);
    }, []);

    const handleUpdateWeek = (status: DayStatus) => {
        if (weekModifyDay === null) return;
        const day = weekModifyDay;
        setWeekModifyDay(null);
        const prevStatus = weeks.find((w) => w.day === day)?.status ?? 'OPEN';
        setWeeks((prev) => prev.map((w) => (w.day === day ? { ...w, status } : w)));
        pendingWeek.add(String(day));
        enqueue({
            message: 'Week day will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    const { purgedLeaves, convertedLeaves, purgedClosures } = await TimetableService.updateWeek(
                        day,
                        status,
                    );
                    purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                    convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                    purgedClosures.forEach((closure) =>
                        socket.emitLocal('timetables:closure:withdraw', { id: closure.id }),
                    );
                } catch (e) {
                    setWeeks((prev) => prev.map((w) => (w.day === day ? { ...w, status: prevStatus } : w)));
                    enqueue({ message: 'Failed to update week schedule', immediate: true });
                    throw e;
                } finally {
                    pendingWeek.remove(String(day));
                }
            },
            onUndo: () => {
                setWeeks((prev) => prev.map((w) => (w.day === day ? { ...w, status: prevStatus } : w)));
                pendingWeek.remove(String(day));
            },
            restore: () => {
                setWeekModifyDay(day);
                setWeekForceEnable(true);
            },
        });
    };

    const handleAddClosure = (entries: CustomTimetable[]) => {
        if (entries.length === 0) return;
        setCustomDialogOpen(false);
        setCustomDialogInitialData(undefined);

        const now = Date.now();
        const tempItems: ClosureItem[] = entries.map((e, i) => ({
            id: `temp_closure_${now + i}`,
            note: e.note,
            date: e.date,
            status: e.status,
        }));
        const tempIds = tempItems.map((t) => t.id);

        setClosures((prev) => [...tempItems, ...prev]);
        pendingClosureAdd.addMany(tempIds);

        enqueue({
            message: `${entries.length === 1 ? 'Closure' : 'Closures'} will be created`,
            undo: true,
            onCommit: async () => {
                pendingTempClosureIdsRef.current.push(...tempIds);
                try {
                    const { purgedLeaves, convertedLeaves } = await TimetableService.createClosure(
                        entries.map((e) => ({
                            note: e.note,
                            date: e.date,
                            status: e.status,
                        })),
                    );
                    purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                    convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                } catch (e) {
                    setClosures((prev) => prev.filter((c) => !tempIds.includes(c.id)));
                    pendingClosureAdd.removeMany(tempIds);
                    pendingTempClosureIdsRef.current = pendingTempClosureIdsRef.current.filter(
                        (id) => !tempIds.includes(id),
                    );
                    closureServerErrors.captureFailure(e);
                    enqueue({ message: e instanceof Error ? e.message : 'Failed to create closure', immediate: true });
                    throw e;
                }
            },
            onUndo: () => {
                setClosures((prev) => prev.filter((c) => !tempIds.includes(c.id)));
                pendingClosureAdd.removeMany(tempIds);
            },
            restore: () => {
                setCustomDialogInitialData({
                    note: entries[0].note,
                    rows: entries.map((e) => ({ date: e.date, status: e.status })),
                });
                setCustomDialogOpen(true);
                setClosureForceEnable(true);
                closureServerErrors.restore();
            },
        });
    };

    const handleRemoveClosure = (id: string) => {
        const previous = closures.find((c) => c.id === id);
        if (!previous) return;
        const restore = () => setClosures((cs) => (cs.some((c) => c.id === id) ? cs : [previous, ...cs]));

        setClosures((cs) => cs.filter((c) => c.id !== id));

        enqueue({
            message: 'Closure will be removed',
            undo: true,
            onCommit: () =>
                TimetableService.withdrawClosure(id).catch((e) => {
                    restore();
                    enqueue({
                        message: e instanceof Error ? e.message : 'Failed to withdraw closure',
                        immediate: true,
                    });
                    throw e;
                }),
            onUndo: restore,
        });
    };

    const handleAddLeave = (entries: EmployeeLeave[]) => {
        if (entries.length === 0) return;
        setLeaveDialogOpen(false);
        setLeaveDialogInitialData(undefined);

        const now = Date.now();
        const tempItems: LeaveItem[] = entries.map((entry, i) => ({
            id: `temp_leave_${now + i}`,
            date: entry.date,
            note: entry.note,
            status: entry.status,
            employee_id: entry.employee_id,
        }));
        const tempIds = tempItems.map((t) => t.id);

        setLeaves((prev) => [...tempItems, ...prev]);
        pendingLeaveAdd.addMany(tempIds);

        enqueue({
            message: `${entries.length === 1 ? 'Leave' : 'Leaves'} will be created`,
            undo: true,
            onCommit: async () => {
                pendingTempLeaveIdsRef.current.push(...tempIds);
                try {
                    await TimetableService.createLeave(
                        entries.map((l) => ({
                            employee_id: l.employee_id,
                            note: l.note,
                            date: l.date,
                            status: l.status,
                        })),
                    );
                } catch (e) {
                    setLeaves((prev) => prev.filter((l) => !tempIds.includes(l.id)));
                    pendingLeaveAdd.removeMany(tempIds);
                    pendingTempLeaveIdsRef.current = pendingTempLeaveIdsRef.current.filter(
                        (id) => !tempIds.includes(id),
                    );
                    leaveServerErrors.captureFailure(e);
                    enqueue({ message: e instanceof Error ? e.message : 'Failed to create leave', immediate: true });
                    throw e;
                }
            },
            onUndo: () => {
                setLeaves((prev) => prev.filter((l) => !tempIds.includes(l.id)));
                pendingLeaveAdd.removeMany(tempIds);
            },
            restore: () => {
                setLeaveDialogInitialData({
                    employee_id: entries[0].employee_id,
                    note: entries[0].note,
                    rows: entries.map((e) => ({ date: e.date, status: e.status })),
                });
                setLeaveDialogOpen(true);
                setLeaveForceEnable(true);
                leaveServerErrors.restore();
            },
        });
    };

    const handleModifyClosure = (id: string) => {
        const closure = closures.find((c) => c.id === id);
        if (!closure) return;
        setClosureModifyId(id);
        setCustomDialogInitialData(toClosureDialogData(closure));
        setCustomDialogOpen(true);
        setClosureForceEnable(false);
        closureServerErrors.clear();
    };

    const handleUpdateClosure = (entries: CustomTimetable[]) => {
        if (entries.length === 0 || !closureModifyId) return;
        const id = closureModifyId;
        const entry = entries[0];
        setClosureModifyId(null);
        setCustomDialogOpen(false);
        setCustomDialogInitialData(undefined);

        const prev = closures.find((c) => c.id === id);
        if (!prev) return;
        const updated: ClosureItem = {
            ...prev,
            note: entry.note,
            date: entry.date,
            status: entry.status,
        };
        setClosures((cs) => cs.map((c) => (c.id === id ? updated : c)));
        pendingClosureAdd.add(id);

        enqueue({
            message: 'Closure will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    const { purgedLeaves, convertedLeaves } = await TimetableService.updateClosure(id, {
                        note: entry.note,
                        date: entry.date,
                        status: entry.status,
                    });
                    purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                    convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                } catch (e) {
                    setClosures((cs) => cs.map((c) => (c.id === id ? prev : c)));
                    closureServerErrors.captureFailure(e);
                    enqueue({ message: e instanceof Error ? e.message : 'Failed to update closure', immediate: true });
                    throw e;
                } finally {
                    pendingClosureAdd.remove(id);
                }
            },
            onUndo: () => {
                setClosures((cs) => cs.map((c) => (c.id === id ? prev : c)));
                pendingClosureAdd.remove(id);
            },
            restore: () => {
                setClosureModifyId(id);
                setCustomDialogInitialData({
                    note: entry.note,
                    rows: [{ date: entry.date, status: entry.status }],
                });
                setCustomDialogOpen(true);
                setClosureForceEnable(true);
                closureServerErrors.restore();
            },
        });
    };

    const handleModifyLeave = (id: string) => {
        const leave = leaves.find((l) => l.id === id);
        if (!leave) return;
        setLeaveModifyId(id);
        setLeaveDialogInitialData(toLeaveDialogData(leave));
        setLeaveDialogOpen(true);
        setLeaveForceEnable(false);
        leaveServerErrors.clear();
    };

    const handleUpdateLeave = (entries: EmployeeLeave[]) => {
        if (entries.length === 0 || !leaveModifyId) return;
        const id = leaveModifyId;
        const entry = entries[0];
        setLeaveModifyId(null);
        setLeaveDialogOpen(false);
        setLeaveDialogInitialData(undefined);

        const prev = leaves.find((l) => l.id === id);
        if (!prev) return;
        const updated: LeaveItem = {
            ...prev,
            date: entry.date,
            note: entry.note,
            status: entry.status,
            employee_id: entry.employee_id,
        };
        setLeaves((ls) => ls.map((l) => (l.id === id ? updated : l)));
        pendingLeaveAdd.add(id);

        enqueue({
            message: 'Leave will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    await TimetableService.updateLeave(id, {
                        employee_id: entry.employee_id,
                        note: entry.note,
                        date: entry.date,
                        status: entry.status,
                    });
                } catch (e) {
                    setLeaves((ls) => ls.map((l) => (l.id === id ? prev : l)));
                    leaveServerErrors.captureFailure(e);
                    enqueue({ message: e instanceof Error ? e.message : 'Failed to update leave', immediate: true });
                    throw e;
                } finally {
                    pendingLeaveAdd.remove(id);
                }
            },
            onUndo: () => {
                setLeaves((ls) => ls.map((l) => (l.id === id ? prev : l)));
                pendingLeaveAdd.remove(id);
            },
            restore: () => {
                setLeaveModifyId(id);
                setLeaveDialogInitialData({
                    employee_id: entry.employee_id,
                    note: entry.note,
                    rows: [{ date: entry.date, status: entry.status }],
                });
                setLeaveDialogOpen(true);
                setLeaveForceEnable(true);
                leaveServerErrors.restore();
            },
        });
    };

    const handleRemoveLeave = (id: string) => {
        const previous = leaves.find((l) => l.id === id);
        if (!previous) return;
        const restore = () => setLeaves((ls) => (ls.some((l) => l.id === id) ? ls : [previous, ...ls]));

        setLeaves((ls) => ls.filter((l) => l.id !== id));

        enqueue({
            message: 'Leave will be removed',
            undo: true,
            onCommit: () =>
                TimetableService.withdrawLeave(id).catch((e) => {
                    restore();
                    enqueue({
                        message: e instanceof Error ? e.message : 'Failed to withdraw leave',
                        immediate: true,
                    });
                    throw e;
                }),
            onUndo: restore,
        });
    };

    const liveCustomDialogInitialData = useMemo(() => {
        if (!customDialogOpen || !closureModifyId || closureForceEnable) return customDialogInitialData;
        const closure = closures.find((c) => c.id === closureModifyId);
        return closure ? toClosureDialogData(closure) : customDialogInitialData;
    }, [customDialogOpen, closureModifyId, closureForceEnable, closures, customDialogInitialData]);

    const liveLeaveDialogInitialData = useMemo(() => {
        if (!leaveDialogOpen || !leaveModifyId || leaveForceEnable) return leaveDialogInitialData;
        const leave = leaves.find((l) => l.id === leaveModifyId);
        return leave ? toLeaveDialogData(leave) : leaveDialogInitialData;
    }, [leaveDialogOpen, leaveModifyId, leaveForceEnable, leaves, leaveDialogInitialData]);

    const closureDialogView = useFrozenWhileOpen<ClosureDialogView>(
        {
            title: closureModifyId ? 'Modify closure' : undefined,
            initialData: liveCustomDialogInitialData,
            singleRow: closureModifyId !== null,
            forceEnable: closureForceEnable,
            onAdd: closureModifyId ? handleUpdateClosure : handleAddClosure,
        },
        customDialogOpen,
    );

    const leaveDialogView = useFrozenWhileOpen<LeaveDialogView>(
        {
            title: leaveModifyId ? 'Modify leave' : undefined,
            initialData: liveLeaveDialogInitialData,
            singleRow: leaveModifyId !== null,
            forceEnable: leaveForceEnable,
            onAdd: leaveModifyId ? handleUpdateLeave : handleAddLeave,
        },
        leaveDialogOpen,
    );

    const ph = { canWrite };
    let placeholder: Omit<PlaceholderConfig, 'vector'> = { show: false };
    if (tab === 'LEAVES' && filteredLeaves.length === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Once a leave is logged it will appear here',
            writeModeDescription: 'Tap + to create a leave',
        };
    } else if (tab === 'CLOSURES' && filteredClosures.length === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Once a closure is scheduled it will appear here',
            writeModeDescription: 'Tap + to create a closure',
        };
    } else if (tab === 'HOLIDAYS' && filteredHolidays.length === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Once public holidays are configured they will appear here',
            writeModeDescription: 'Once public holidays are configured they will appear here',
        };
    } else if (tab === 'WEEKS') {
        if (!weekSchedule)
            placeholder = {
                show: true,
                ...ph,
                title: 'Nothing here yet',
                readModeDescription: 'Once the week schedule is set up it will appear here',
                writeModeDescription: 'Once the week schedule is set up it will appear here',
            };
        else if (filteredDayCount === 0)
            placeholder = {
                show: true,
                ...ph,
                title: 'Nothing here yet',
                readModeDescription: 'No days match your search, try a different term',
                writeModeDescription: 'No days match your search, try a different term',
            };
    }

    return {
        canWrite,
        writeLocked,
        tab,
        setTab,
        query,
        employeeRecords,
        weeks,
        holidays,
        closures,
        leaves,
        closedDates,
        closedWeekdays,
        weekSchedule,
        pendingClosureAddIds: pendingClosureAdd.ids,
        pendingLeaveAddIds: pendingLeaveAdd.ids,
        pendingWeekIds: pendingWeek.ids,
        pendingHolidayIds: pendingHoliday.ids,
        customDialogOpen,
        setCustomDialogOpen,
        customDialogInitialData,
        setCustomDialogInitialData,
        leaveDialogOpen,
        setLeaveDialogOpen,
        leaveDialogInitialData,
        setLeaveDialogInitialData,
        closureServerErrors: closureServerErrors.serverErrors,
        clearClosureServerErrors: closureServerErrors.clear,
        leaveServerErrors: leaveServerErrors.serverErrors,
        clearLeaveServerErrors: leaveServerErrors.clear,
        weekModifyDay,
        setWeekModifyDay,
        holidayModifyId,
        setHolidayModifyId,
        weekForceEnable,
        holidayForceEnable,
        closureModifyId,
        setClosureModifyId,
        leaveModifyId,
        setLeaveModifyId,
        closureForceEnable,
        setClosureForceEnable,
        leaveForceEnable,
        setLeaveForceEnable,
        filteredHolidays,
        filteredClosures,
        filteredLeaves,
        handleModifyHoliday,
        handleUpdateHoliday,
        handleModifyWeek,
        handleUpdateWeek,
        handleRemoveClosure,
        handleModifyClosure,
        handleRemoveLeave,
        handleModifyLeave,
        closureDialogView,
        leaveDialogView,
        placeholder,
    };
}
