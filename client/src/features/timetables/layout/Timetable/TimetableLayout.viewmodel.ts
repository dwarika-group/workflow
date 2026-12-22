import { searchKeywords } from 'utils/searchKeywords';
import { useSelectableText } from 'hooks/useSelectableText';
import { useSubmittedSearch } from 'providers/LayoutProvider/useSubmittedSearch';
import { useState, useEffect, useMemo, useCallback, startTransition } from 'react';
import { useIdSet } from 'hooks/useIdSet';
import dayjs from 'utils/dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useAuthContext, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar, useTimeFilters } from 'providers/LayoutProvider';
import { MIN_BUSY_MS } from 'providers/LayoutProvider/LayoutProvider.model';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { replaceById, restoreById, settleTempItems } from 'utils/pagination';
import { useNavigationContext } from 'routes/NavigationContext';
import type { PlaceholderConfig } from 'providers/LayoutProvider';
import { TimetableService } from 'features/timetables/shared/service/TimetableService';
import { serverFieldErrorsOf, useDialog } from 'components';
import { useCalendarContext } from 'providers/CalendarProvider';
import { TIMETABLE_STORE } from 'providers/CalendarProvider/CalendarProvider.cache';
import type { PendingChanges } from 'services/indexedDb';
import socket from 'services/socketClient';
import { useLeaveEditor } from 'features/timetables/leave/hooks/useLeaveEditor';
import { previewOfficeDayCascade } from 'features/timetables/shared/utility/officeDayCascade';
import type { OfficeDayCascade } from 'features/timetables/shared/utility/officeDayCascade';
import type { SocketWeek } from 'services/socketClient';
import type { WeekDay, DayStatus, ClosureItem, CustomTimetable } from 'features/timetables/shared/utility/types';
import { readTabId } from 'utils/tabs';
import { getVisibleWeekDays } from 'features/timetables/weeks/record/WeeksItemRecord.model';
import {
    filterTimetableLeaves,
    matchesTimetableDate,
    UNKNOWN_TIMETABLE_EMPLOYEE,
} from 'features/timetables/shared/utility/timetableSearch';
import { TABS, toClosureDialogData } from './TimetableLayout.model';
import type { ClosureDialogInstance, HolidayDialogInstance, WeekDialogInstance } from './TimetableLayout.types';

export function useTimetableLayoutViewModel() {
    const { enqueue } = useToastContext();
    const { user } = useAuthContext();
    const { page } = useNavigationContext();
    useSelectableText(page === 'TIMETABLES');
    const appBar = useAppBar('TIMETABLES');
    const {
        query: draftQuery,
        onSearch,
        filters: searchFilters,
        register,
        setHintText,
        setHistorySource,
    } = appBar.search;
    const filters = useTimeFilters(searchFilters);
    const { setFakeBusy } = appBar;
    const query = useSubmittedSearch(draftQuery, onSearch, setFakeBusy);
    const { employees: employeeRecords, getEmployeeById } = useEmployeeContext();
    const { canWrite, writeLocked } = useModuleMode('TIMETABLES');

    const {
        weeks,
        holidays,
        setHolidays,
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
            orderToggle: true,
            hint: activeTabConfig.hint,
        });
    const leaveEditor = useLeaveEditor();
    const weekDialog = useDialog<WeekDialogInstance>();
    const holidayDialog = useDialog<HolidayDialogInstance>();
    const closureDialog = useDialog<ClosureDialogInstance>();
    const pendingWeek = useIdSet();
    const pendingCascadeLeaves = useIdSet();
    const pendingHoliday = useIdSet();

    useEffect(() => {
        if (page !== 'TIMETABLES') return;
        setHintText(activeTabConfig.hint);
        setHistorySource(tab);
        return () => setHistorySource(null);
    }, [page, tab, activeTabConfig, setHintText, setHistorySource]);

    useEffect(() => {
        if (page === 'TIMETABLES') setFakeBusy(MIN_BUSY_MS);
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
        const filtered = query.trim()
            ? holidays.filter((h) => matchesTimetableDate(keywords, h, h.name))
            : [...holidays];
        return filtered.sort((a, b) =>
            filters.order === 'OLD' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [holidays, query, filters.order]);

    const filteredClosures = useMemo(() => {
        const keywords = searchKeywords(query);
        const filtered = query.trim()
            ? closures.filter((closure) => {
                  const employee = closure.employee_id ? getEmployeeById(closure.employee_id) : undefined;
                  return matchesTimetableDate(
                      keywords,
                      closure,
                      closure.note,
                      closure.employee_id ?? UNKNOWN_TIMETABLE_EMPLOYEE,
                      employee?.name,
                      employee?.designation,
                      employee?.department,
                  );
              })
            : [...closures];
        return filtered.sort((a, b) =>
            filters.order === 'OLD' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [closures, query, filters.order, getEmployeeById]);

    const filteredLeaves = useMemo(
        () => filterTimetableLeaves(leaves, query, filters.order, getEmployeeById),
        [leaves, query, filters.order, getEmployeeById],
    );

    const handleModifyHoliday = useCallback(
        (id: string) => {
            const holiday = holidays.find((item) => item.id === id);
            if (!holiday || holiday.date < dayjs().format('YYYY-MM-DD')) return;
            holidayDialog.open({ id, forceEnable: false });
        },
        [holidays, holidayDialog],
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

    const cascadePending = ({ purgedLeaves, convertedLeaves, purgedClosures }: OfficeDayCascade): PendingChanges[] => [
        {
            employeeId: user?.id,
            store: TIMETABLE_STORE.leave,
            ids: [...purgedLeaves.map(({ id }) => id), ...convertedLeaves.map(({ after }) => after.id)],
        },
        { employeeId: user?.id, store: TIMETABLE_STORE.closure, ids: purgedClosures.map(({ id }) => id) },
    ];

    const settleOfficeDayCascade = ({ convertedLeaves }: OfficeDayCascade) =>
        pendingCascadeLeaves.removeMany(convertedLeaves.map(({ after }) => after.id));

    const handleUpdateHoliday = (status: DayStatus, id: string, close: () => void) => {
        close();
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
        enqueueUndoable(enqueue, {
            message: 'Holiday will be updated',
            failure: 'Failed to update holiday',
            commit: () => TimetableService.updateHoliday(id, status),
            pending: [
                { employeeId: user?.id, store: TIMETABLE_STORE.holiday, ids: affected.map(({ id }) => id) },
                ...cascadePending(cascade),
            ],
            onSuccess: (result) => {
                if (result === undefined) return;
                if (result === null) {
                    showHolidays(true);
                    undoOfficeDayCascade(cascade);
                    setHolidays((hs) => hs.filter((h) => h.id !== id));
                    return;
                }
                const { holidays: updated, purgedLeaves, convertedLeaves, purgedClosures } = result;
                updated.forEach((holiday) => socket.emitLocal('timetables:holiday:modify', { holiday }));
                purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                purgedClosures.forEach((closure) =>
                    socket.emitLocal('timetables:closure:withdraw', { id: closure.id }),
                );
            },
            revert: () => {
                showHolidays(true);
                undoOfficeDayCascade(cascade);
            },
            settle: () => {
                pendingHoliday.remove(id);
                settleOfficeDayCascade(cascade);
            },
            reopen: () => holidayDialog.open({ id, forceEnable: true, status }),
        });
    };

    const handleModifyWeek = useCallback((day: WeekDay) => weekDialog.open({ day, forceEnable: false }), [weekDialog]);

    const handleUpdateWeek = (status: DayStatus, day: WeekDay, close: () => void) => {
        close();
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
        enqueueUndoable(enqueue, {
            message: 'Week day will be updated',
            failure: 'Failed to update week day',
            commit: () => TimetableService.updateWeek(day, status),
            pending: [
                { employeeId: user?.id, store: TIMETABLE_STORE.week, ids: target ? [target.id] : [] },
                ...cascadePending(cascade),
            ],
            onSuccess: (result) => {
                if (result === undefined) return;
                if (result === null) {
                    showWeek(prevStatus);
                    undoOfficeDayCascade(cascade);
                    return;
                }
                const { purgedLeaves, convertedLeaves, purgedClosures } = result;
                purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
                purgedClosures.forEach((closure) =>
                    socket.emitLocal('timetables:closure:withdraw', { id: closure.id }),
                );
            },
            revert: () => {
                showWeek(prevStatus);
                undoOfficeDayCascade(cascade);
            },
            settle: () => {
                pendingWeek.remove(String(day));
                settleOfficeDayCascade(cascade);
            },
            reopen: () => weekDialog.open({ day, forceEnable: true, status }),
        });
    };

    const handleAddClosure = (entries: CustomTimetable[], close: () => void) => {
        if (!user || entries.length === 0) return;
        close();

        const now = Date.now();
        const tempItems: ClosureItem[] = entries.map((e, i) => ({
            id: `temp_closure_${now + i}`,
            employee_id: user.id,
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
                return status === 'CLOSED' ? status : undefined;
            },
            entries.reduce((earliest, entry) => (entry.date < earliest ? entry.date : earliest), todayKey),
        );
        applyOfficeDayCascade(addCascade);
        let queued = false;

        enqueueUndoable(enqueue, {
            message: `${entries.length === 1 ? 'Closure' : 'Closures'} will be created`,
            failure: 'Failed to create closure',
            pending: cascadePending(addCascade),
            commit: () => {
                pendingTempClosureIdsRef.current.push(...tempIds);
                return TimetableService.createClosure(
                    entries.map((e) => ({
                        employee_id: user.id,
                        note: e.note,
                        date: e.date,
                        status: e.status,
                    })),
                    tempIds,
                );
            },
            onSuccess: (result) => {
                if (result === undefined) {
                    queued = true;
                    return;
                }
                if (result === null) {
                    undoOfficeDayCascade(addCascade);
                    setClosures((prev) => prev.filter((c) => !tempIds.includes(c.id)));
                    return;
                }
                const { closures: created, purgedLeaves, convertedLeaves } = result;
                created.forEach((closure) => socket.emitLocal('timetables:closure:create', { closure }));
                setClosures((prev) => settleTempItems(prev, tempIds, created));
                purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
            },
            revert: () => {
                undoOfficeDayCascade(addCascade);
                setClosures((prev) => prev.filter((c) => !tempIds.includes(c.id)));
            },
            settle: () => {
                settleOfficeDayCascade(addCascade);
                if (queued) return;
                pendingClosureAdd.removeMany(tempIds);
                pendingTempClosureIdsRef.current = pendingTempClosureIdsRef.current.filter(
                    (id) => !tempIds.includes(id),
                );
            },
            reopen: (error) =>
                closureDialog.open({
                    modifyId: null,
                    forceEnable: true,
                    initialData: {
                        note: entries[0].note,
                        rows: entries.map((e) => ({ date: e.date, status: e.status })),
                    },
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleRemoveClosure = (id: string) => {
        const index = closures.findIndex((c) => c.id === id);
        const previous = closures[index];
        if (!previous) return;

        setClosures((cs) => cs.filter((c) => c.id !== id));

        enqueueUndoable(enqueue, {
            message: 'Closure will be removed',
            failure: 'Failed to remove closure',
            commit: () => TimetableService.withdrawClosure(id),
            pending: [{ employeeId: user?.id, store: TIMETABLE_STORE.closure, ids: [id] }],
            revert: () => setClosures((cs) => restoreById(cs, previous, index)),
        });
    };

    const handleModifyClosure = (id: string) => {
        const closure = closures.find((c) => c.id === id);
        if (!closure) return;
        closureDialog.open({ modifyId: id, initialData: toClosureDialogData(closure), forceEnable: false });
    };

    const handleUpdateClosure = (entries: CustomTimetable[], id: string, close: () => void) => {
        if (entries.length === 0) return;
        const entry = entries[0];
        close();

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
            (date) => (date === entry.date && entry.status === 'CLOSED' ? entry.status : undefined),
            dayjs().format('YYYY-MM-DD'),
        );
        applyOfficeDayCascade(updateCascade);

        enqueueUndoable(enqueue, {
            message: 'Closure will be updated',
            failure: 'Failed to update closure',
            pending: [
                { employeeId: user?.id, store: TIMETABLE_STORE.closure, ids: [id] },
                ...cascadePending(updateCascade),
            ],
            commit: () =>
                TimetableService.updateClosure(id, {
                    note: entry.note,
                    date: entry.date,
                    status: entry.status,
                }),
            onSuccess: (result) => {
                if (result === undefined) return;
                if (result === null) {
                    undoOfficeDayCascade(updateCascade);
                    setClosures((cs) => cs.filter((c) => c.id !== id));
                    return;
                }
                const { closure, purgedLeaves, convertedLeaves } = result;
                socket.emitLocal('timetables:closure:modify', { closure });
                purgedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:withdraw', { id: leave.id }));
                convertedLeaves.forEach((leave) => socket.emitLocal('timetables:leave:modify', { leave }));
            },
            revert: () => {
                setClosures((cs) => replaceById(cs, prev));
                undoOfficeDayCascade(updateCascade);
            },
            settle: () => {
                pendingClosureAdd.remove(id);
                settleOfficeDayCascade(updateCascade);
            },
            reopen: (error) =>
                closureDialog.open({
                    modifyId: id,
                    forceEnable: true,
                    initialData: { note: entry.note, rows: [{ date: entry.date, status: entry.status }] },
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleSaveClosure = (entries: CustomTimetable[], instance: ClosureDialogInstance, close: () => void) =>
        instance.modifyId ? handleUpdateClosure(entries, instance.modifyId, close) : handleAddClosure(entries, close);

    const closureDialogPropsOf = ({ modifyId, initialData, forceEnable }: ClosureDialogInstance) => {
        const closure = modifyId && !forceEnable ? closures.find((c) => c.id === modifyId) : undefined;
        return {
            initialData: closure ? toClosureDialogData(closure) : initialData,
            closedDates: new Set([
                ...holidays.filter((holiday) => holiday.status === 'CLOSED').map((holiday) => holiday.date),
                ...closures.filter((item) => item.id !== modifyId).map((item) => item.date),
            ]),
        };
    };

    const weekStatusOf = ({ day, status }: WeekDialogInstance) =>
        status ?? weeks.find((w) => w.day === day)?.status ?? 'OPEN';
    const holidayStatusOf = ({ id, status }: HolidayDialogInstance) =>
        status ?? holidays.find((h) => h.id === id)?.status ?? 'OPEN';

    const ph = { canWrite };
    let placeholder: Omit<PlaceholderConfig, 'vector'> = { show: false };
    if (tab === 'LEAVES' && filteredLeaves.length === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Leaves will appear here',
            writeModeDescription: 'Tap + to create a leave',
        };
    } else if (tab === 'CLOSURES' && filteredClosures.length === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Closures will appear here',
            writeModeDescription: 'Tap + to create a closure',
        };
    } else if (tab === 'HOLIDAYS' && filteredHolidays.length === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Public holidays will appear here',
            writeModeDescription: 'Public holidays will appear here',
        };
    } else if (tab === 'WEEKS' && filteredDayCount === 0) {
        placeholder = {
            show: true,
            ...ph,
            title: 'Nothing here yet',
            readModeDescription: 'Weekdays will appear here',
            writeModeDescription: 'Weekdays will appear here',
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
        currentEmployeeId: user?.id,
        weeks,
        holidays,
        closures,
        leaves,
        closedDates,
        closedWeekdays,
        weekSchedule,
        pendingClosureAddIds: pendingClosureAdd.ids,
        pendingWeekIds: pendingWeek.ids,
        weekDescending: filters.order === 'NEW',
        pendingHolidayIds: pendingHoliday.ids,
        weekDialog,
        holidayDialog,
        closureDialog,
        weekStatusOf,
        holidayStatusOf,
        closureDialogPropsOf,
        handleSaveClosure,
        filteredHolidays,
        filteredClosures,
        filteredLeaves,
        handleModifyHoliday,
        handleUpdateHoliday,
        handleModifyWeek,
        handleUpdateWeek,
        handleRemoveClosure,
        handleModifyClosure,
        placeholder,
        listResetKey: `${query}\n${filters.order}`,
    };
}
