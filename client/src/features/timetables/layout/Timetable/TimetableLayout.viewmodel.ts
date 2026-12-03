import { searchKeywords } from 'utils/searchKeywords';
import { useSelectableText } from 'hooks/useSelectableText';
import { useSubmittedSearch } from 'providers/LayoutProvider/useSubmittedSearch';
import { useState, useEffect, useMemo, useCallback, useRef, startTransition } from 'react';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useIdSet } from 'hooks/useIdSet';
import dayjs from 'utils/dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useAuthContext, useModuleMode } from 'providers/AuthProvider';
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
import { useLeaveEditor } from 'features/timetables/leave/hooks/useLeaveEditor';
import { previewOfficeDayCascade } from 'features/timetables/shared/utility/officeDayCascade';
import type { OfficeDayCascade } from 'features/timetables/shared/utility/officeDayCascade';
import type { SocketWeek } from 'services/socketClient';
import type { WeekDay, DayStatus, ClosureItem, CustomTimetable } from 'features/timetables/shared/utility/types';
import { readTabId } from 'utils/tabs';
import { getVisibleWeekDays } from 'features/timetables/weeks/record/WeeksItemRecord.model';
import { matchesTimetableDate, UNKNOWN_TIMETABLE_EMPLOYEE } from 'features/timetables/shared/utility/timetableSearch';
import { TABS, toClosureDialogData } from './TimetableLayout.model';
import type { ClosureDialogView, LeaveDialogView } from './TimetableLayout.types';
import { failureMessage } from 'services/apiClient';

export function useTimetableLayoutViewModel() {
    const { enqueue } = useToastContext();
    const { user } = useAuthContext();
    const { page } = useNavigationContext();
    useSelectableText(page === 'TIMETABLES');
    const appBar = useAppBar('TIMETABLES');
    const { query: draftQuery, onSearch, filters, register, setEnabled, setHintText, setHistorySource } = appBar.search;
    const { setFakeBusy } = appBar;
    const query = useSubmittedSearch(draftQuery, onSearch, setFakeBusy);
    const { employees: employeeRecords, getEmployeeById } = useEmployeeContext();
    const { canWrite, writeLocked } = useModuleMode('TIMETABLES');

    const {
        weeks,
        holidays,
        closures,
        setClosures,
        leaves,
        closedDates,
        closedWeekdays,
        weekSchedule,
        pendingTempClosureIdsRef,
        subscribeClosureCreated,
    } = useCalendarContext();

    const pendingClosureAdd = useIdSet();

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
    const closureServerErrors = useContentDialogServerErrors();
    const leaveServerErrors = useContentDialogServerErrors();
    const leaveEditor = useLeaveEditor(leaveServerErrors);
    const {
        leaveDialogOpen,
        leaveModifyId,
        leaveForceEnable,
        liveLeaveDialogInitialData,
        handleAddLeave,
        handleUpdateLeave,
    } = leaveEditor;

    const [weekModifyDay, setWeekModifyDay] = useState<WeekDay | null>(null);
    const [holidayModifyId, setHolidayModifyId] = useState<string | null>(null);
    const pendingWeek = useIdSet();
    const pendingCascadeLeaves = useIdSet();
    const pendingHoliday = useIdSet();
    const [weekForceEnable, setWeekForceEnable] = useState(false);
    const [holidayForceEnable, setHolidayForceEnable] = useState(false);

    const [closureModifyId, setClosureModifyId] = useState<string | null>(null);
    const [closureForceEnable, setClosureForceEnable] = useState(false);
    const closureBlockedDates = useMemo(
        () =>
            new Set([
                ...holidays.filter((holiday) => holiday.status === 'CLOSED').map((holiday) => holiday.date),
                ...closures.filter((closure) => closure.id !== closureModifyId).map((closure) => closure.date),
            ]),
        [closures, closureModifyId, holidays],
    );

    useEffect(() => {
        if (page !== 'TIMETABLES') return;
        setEnabled(tab !== 'WEEKS' ? { filter: { year: false } } : { filter: false });
        setHintText(activeTabConfig.hint);
        setHistorySource(tab);
        return () => setHistorySource(null);
    }, [page, tab, activeTabConfig, setEnabled, setHintText, setHistorySource]);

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

    const filteredDayCount = weekSchedule ? getVisibleWeekDays(weekSchedule, query).length : 0;

    const filteredHolidays = useMemo(() => {
        const keywords = searchKeywords(query);
        const filtered = keywords.length
            ? holidays.filter((h) => matchesTimetableDate(keywords, h, h.name))
            : [...holidays];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [holidays, query, filters.order]);

    const filteredClosures = useMemo(() => {
        const keywords = searchKeywords(query);
        const filtered = keywords.length
            ? closures.filter((closure) => {
                  const employee = closure.employee_id ? getEmployeeById(closure.employee_id) : undefined;
                  return matchesTimetableDate(
                      keywords,
                      closure,
                      closure.note,
                      closure.employee_id ?? UNKNOWN_TIMETABLE_EMPLOYEE,
                      employee?.name,
                      employee?.designation,
                  );
              })
            : [...closures];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [closures, query, filters.order, getEmployeeById]);

    const filteredLeaves = useMemo(() => {
        const keywords = searchKeywords(query);
        const filtered = keywords.length
            ? leaves.filter((l) => {
                  const employee = getEmployeeById(l.employee_id);
                  return matchesTimetableDate(
                      keywords,
                      l,
                      l.note,
                      l.employee_id,
                      employee?.name,
                      employee?.designation,
                      employee?.department,
                  );
              })
            : [...leaves];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [leaves, query, filters.order, getEmployeeById]);

    const handleModifyHoliday = useCallback(
        (id: string) => {
            const holiday = holidays.find((item) => item.id === id);
            if (!holiday || holiday.date < dayjs().format('YYYY-MM-DD')) return;
            setHolidayModifyId(id);
            setHolidayForceEnable(false);
        },
        [holidays],
    );

    const applyOfficeDayCascade = ({ purgedLeaves, convertedLeaves, purgedClosures }: OfficeDayCascade) => {
        purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
        convertedLeaves.forEach(({ after }) => socket.emitLocal('timetables:leave:modify', { leave: after }));
        purgedClosures.forEach((closure) => socket.emitLocal('timetables:closure:withdraw', { id: closure.id }));
        pendingCascadeLeaves.addMany(convertedLeaves.map(({ after }) => after.id));
    };

    const undoOfficeDayCascade = ({ purgedLeaves, convertedLeaves, purgedClosures }: OfficeDayCascade) => {
        purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:create', { leave }));
        convertedLeaves.forEach(({ before }) => socket.emitLocal('timetables:leave:modify', { leave: before }));
        purgedClosures.forEach((closure) => socket.emitLocal('timetables:closure:create', { closure }));
    };

    const settleOfficeDayCascade = ({ convertedLeaves }: OfficeDayCascade) =>
        pendingCascadeLeaves.removeMany(convertedLeaves.map(({ after }) => after.id));

    const handleUpdateHoliday = (status: DayStatus) => {
        if (!holidayModifyId) return;
        const id = holidayModifyId;
        setHolidayModifyId(null);
        const target = holidays.find((h) => h.id === id);
        if (!target || target.date < dayjs().format('YYYY-MM-DD')) return;
        const today = dayjs().format('YYYY-MM-DD');
        const affected = holidays.filter((h) => h.id === id || (h.name === target.name && h.date >= today));
        const affectedDates = new Set(affected.map((h) => h.date));
        const cascade = previewOfficeDayCascade(
            { leaves, closures },
            (date) => (affectedDates.has(date) ? status : undefined),
            today,
        );
        const showHolidays = (useOriginal: boolean) =>
            affected.forEach((holiday) =>
                socket.emitLocal('timetables:holiday:modify', {
                    holiday: useOriginal ? holiday : { ...holiday, status },
                }),
            );
        showHolidays(false);
        applyOfficeDayCascade(cascade);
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
                    showHolidays(true);
                    undoOfficeDayCascade(cascade);
                    enqueue({ message: failureMessage(e, 'Failed to update holiday'), immediate: true });
                    throw e;
                } finally {
                    pendingHoliday.remove(id);
                    settleOfficeDayCascade(cascade);
                }
            },
            onUndo: () => {
                showHolidays(true);
                undoOfficeDayCascade(cascade);
                settleOfficeDayCascade(cascade);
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
        const target = weeks.find((w) => w.day === day);
        const prevStatus = target?.status ?? 'OPEN';
        const today = dayjs().format('YYYY-MM-DD');
        const cascade = previewOfficeDayCascade(
            { leaves, closures },
            (date) => (dayjs(date).day() === day ? status : undefined),
            today,
        );
        const showWeek = (nextStatus: DayStatus) =>
            socket.emitLocal('timetables:week:modify', { week: { ...target, day, status: nextStatus } as SocketWeek });
        showWeek(status);
        applyOfficeDayCascade(cascade);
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
                    showWeek(prevStatus);
                    undoOfficeDayCascade(cascade);
                    enqueue({ message: failureMessage(e, 'Failed to update week schedule'), immediate: true });
                    throw e;
                } finally {
                    pendingWeek.remove(String(day));
                    settleOfficeDayCascade(cascade);
                }
            },
            onUndo: () => {
                showWeek(prevStatus);
                undoOfficeDayCascade(cascade);
                settleOfficeDayCascade(cascade);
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
            employee_id: user?.id,
            note: e.note,
            date: e.date,
            status: e.status,
        }));
        const tempIds = tempItems.map((t) => t.id);

        setClosures((prev) => [...tempItems, ...prev]);
        pendingClosureAdd.addMany(tempIds);
        const statusByDate = new Map(entries.map((e) => [e.date, e.status]));
        const today = dayjs();
        const todayKey = today.format('YYYY-MM-DD');
        const addCascade = previewOfficeDayCascade(
            { leaves, closures: [] },
            (date) => {
                const status = statusByDate.get(date);
                return date >= todayKey || status === 'CLOSED' ? status : undefined;
            },
            entries.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), todayKey),
        );
        applyOfficeDayCascade(addCascade);

        enqueue({
            message: `${entries.length === 1 ? 'Closure' : 'Closures'} will be created`,
            undo: true,
            onCommit: async () => {
                pendingTempClosureIdsRef.current.push(...tempIds);
                try {
                    const { closures, purgedLeaves, convertedLeaves } = await TimetableService.createClosure(
                        entries.map((e) => ({
                            note: e.note,
                            date: e.date,
                            status: e.status,
                        })),
                    );
                    closures.forEach((closure) => socket.emitLocal('timetables:closure:create', { closure }));
                    purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                    convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                    settleOfficeDayCascade(addCascade);
                } catch (e) {
                    undoOfficeDayCascade(addCascade);
                    settleOfficeDayCascade(addCascade);
                    setClosures((prev) => prev.filter((c) => !tempIds.includes(c.id)));
                    pendingClosureAdd.removeMany(tempIds);
                    pendingTempClosureIdsRef.current = pendingTempClosureIdsRef.current.filter(
                        (id) => !tempIds.includes(id),
                    );
                    closureServerErrors.captureFailure(e);
                    enqueue({ message: failureMessage(e, 'Failed to create closure'), immediate: true });
                    throw e;
                }
            },
            onUndo: () => {
                undoOfficeDayCascade(addCascade);
                settleOfficeDayCascade(addCascade);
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
                        message: failureMessage(e, 'Failed to withdraw closure'),
                        immediate: true,
                    });
                    throw e;
                }),
            onUndo: restore,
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
        const updateCascade = previewOfficeDayCascade(
            { leaves, closures: [] },
            (date) => (date === entry.date ? entry.status : undefined),
            dayjs().format('YYYY-MM-DD'),
        );
        applyOfficeDayCascade(updateCascade);

        enqueue({
            message: 'Closure will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    const { closure, purgedLeaves, convertedLeaves } = await TimetableService.updateClosure(id, {
                        note: entry.note,
                        date: entry.date,
                        status: entry.status,
                    });
                    socket.emitLocal('timetables:closure:modify', { closure });
                    purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                    convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                } catch (e) {
                    setClosures((cs) => cs.map((c) => (c.id === id ? prev : c)));
                    undoOfficeDayCascade(updateCascade);
                    closureServerErrors.captureFailure(e);
                    enqueue({ message: failureMessage(e, 'Failed to update closure'), immediate: true });
                    throw e;
                } finally {
                    pendingClosureAdd.remove(id);
                    settleOfficeDayCascade(updateCascade);
                }
            },
            onUndo: () => {
                setClosures((cs) => cs.map((c) => (c.id === id ? prev : c)));
                undoOfficeDayCascade(updateCascade);
                settleOfficeDayCascade(updateCascade);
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

    const liveCustomDialogInitialData = useMemo(() => {
        if (!customDialogOpen || !closureModifyId || closureForceEnable) return customDialogInitialData;
        const closure = closures.find((c) => c.id === closureModifyId);
        return closure ? toClosureDialogData(closure) : customDialogInitialData;
    }, [customDialogOpen, closureModifyId, closureForceEnable, closures, customDialogInitialData]);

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

    const pendingLeaveIds = useMemo(
        () => new Set([...leaveEditor.pendingLeaveAddIds, ...pendingCascadeLeaves.ids]),
        [leaveEditor.pendingLeaveAddIds, pendingCascadeLeaves.ids],
    );

    return {
        ...leaveEditor,
        pendingLeaveAddIds: pendingLeaveIds,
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
        closureBlockedDates,
        closedWeekdays,
        weekSchedule,
        pendingClosureAddIds: pendingClosureAdd.ids,
        pendingWeekIds: pendingWeek.ids,
        pendingHolidayIds: pendingHoliday.ids,
        customDialogOpen,
        setCustomDialogOpen,
        customDialogInitialData,
        setCustomDialogInitialData,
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
        closureForceEnable,
        setClosureForceEnable,
        filteredHolidays,
        filteredClosures,
        filteredLeaves,
        handleModifyHoliday,
        handleUpdateHoliday,
        handleModifyWeek,
        handleUpdateWeek,
        handleRemoveClosure,
        handleModifyClosure,
        closureDialogView,
        leaveDialogView,
        placeholder,
    };
}
