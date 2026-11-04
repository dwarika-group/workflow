import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import dayjs from 'utils/dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useModulePermission, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import type { Employee } from 'providers/EmployeeProvider';
import { AttendanceService, SYSTEM_DEVICE_ID } from 'features/attendance/shared/service/AttendanceService';
import type {
    AttendanceDayRow,
    AttendanceAverages,
    AttendanceMonth,
    AttendancePunch,
    AttendanceDevice,
} from 'features/attendance/shared/service/AttendanceService';
import type { FilterValues } from 'features/attendance/records/dialog/Filter';
import { findCountryForTimezone } from 'features/attendance/devices/dialog/Device';
import { useCalendarContext } from 'providers/CalendarProvider';
import { TimetableService } from 'features/timetables/shared';
import type { LeaveItem, EmployeeLeave } from 'features/timetables/shared';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import { readTabId } from 'utils/tabs';
import {
    getCachedAttendanceMonth,
    cacheAttendanceMonth,
    removeCachedAttendanceMonth,
} from 'features/attendance/records/AttendanceRecords.cache';
import {
    TABS,
    buildDisplayRows,
    buildAttendanceCsv,
    summarizeAttendance,
    toLeaveFormData,
} from './AttendanceLayout.model';
import { useAttendanceDevices } from './useAttendanceDevices';
import { useAttendanceCalendar } from './useAttendanceCalendar';

export function useAttendanceLayoutViewModel() {
    const { user } = useAuthContext();
    const { employees, subscribeEmployeeUpdated, getEmployeeById } = useEmployeeContext();
    const { page, params } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('ATTENDANCE');
    const { query, register, setEnabled, setHintText, setHistorySource } = appBar.search;
    const { setBusyMode, setFakeBusy } = appBar;
    const { canRead: hasAttendance, canWrite: hasWriteAccess } = useModulePermission('ATTENDANCE');
    const { canWrite, writeLocked } = useModuleMode('ATTENDANCE');

    const { leaves, setLeaves, weeks, closedDates, closedWeekdays, pendingTempLeaveIdsRef, subscribeLeaveCreated } =
        useCalendarContext();

    const activeEmployees = useMemo(() => employees.filter((e) => !e.is_deleted), [employees]);

    const selfEmployee = useMemo(
        () => activeEmployees.find((e) => e.id === user?.id) ?? null,
        [activeEmployees, user?.id],
    );

    const now = dayjs();
    const scoped = useScopedStorage();
    const [storedTab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.attendance, TABS[0].id)));
    const tab = storedTab === 'DEVICES' && (!canWrite || writeLocked) ? 'RECORDS' : storedTab;
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.attendance, id);
    };

    const tabs = useMemo(
        () => TABS.map((t) => (t.id === 'DEVICES' ? { ...t, hidden: !canWrite, disabled: writeLocked } : t)),
        [canWrite, writeLocked],
    );

    if (page === 'ATTENDANCE')
        register({
            searchEnabled: tab === 'LEAVES' || tab === 'DEVICES',
            filtersEnabled: tab === 'LEAVES',
            yearDisabled: true,
            hint: `Search ${tab === 'DEVICES' ? 'devices' : 'leaves'}…`,
        });

    const isFirstQueryRef = useRef(true);
    useEffect(() => {
        if (isFirstQueryRef.current) {
            isFirstQueryRef.current = false;
            return;
        }
        if (tab === 'LEAVES' || tab === 'DEVICES') setFakeBusy();
    }, [query, tab, setFakeBusy]);
    const [filterOpen, setFilterOpen] = useState(false);
    const [employee, setEmployee] = useState<Employee | null>(null);
    const [device, setDevice] = useState<AttendanceDevice | null>(null);
    const [month, setMonth] = useState(now.month() + 1);
    const [year, setYear] = useState(now.year());
    const [rows, setRows] = useState<AttendanceDayRow[]>([]);
    const [averages, setAverages] = useState<AttendanceAverages | null>(null);
    const [animKey, setAnimKey] = useState(0);

    const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
    const [leaveDialogInitialData, setLeaveDialogInitialData] = useState<LeaveFormData | undefined>(undefined);
    const [leaveModifyId, setLeaveModifyId] = useState<string | null>(null);
    const [leaveForceEnable, setLeaveForceEnable] = useState(false);
    const pendingLeaveAdd = useIdSet();
    const liveLeaveDialogInitialData = useMemo(() => {
        if (!leaveDialogOpen || !leaveModifyId || leaveForceEnable) return leaveDialogInitialData;
        const leave = leaves.find((l) => l.id === leaveModifyId);
        return leave ? toLeaveFormData(leave) : leaveDialogInitialData;
    }, [leaveDialogOpen, leaveModifyId, leaveForceEnable, leaves, leaveDialogInitialData]);

    const initializedRef = useRef(false);
    const employeeRef = useRef(employee);
    const deviceRef = useRef(device);
    const currentDeviceIdRef = useRef<string | null>(device?.id ?? null);
    const monthRef = useRef(month);
    const yearRef = useRef(year);
    const attendanceCacheRef = useRef<Map<string, AttendanceMonth>>(new Map());
    const ownerIdRef = useRef(user?.id ?? null);
    useEffect(() => {
        ownerIdRef.current = user?.id ?? null;
    }, [user?.id]);
    useEffect(() => {
        employeeRef.current = employee;
    }, [employee]);
    useEffect(() => {
        deviceRef.current = device;
        currentDeviceIdRef.current = device?.id ?? null;
    }, [device]);
    useEffect(() => {
        monthRef.current = month;
    }, [month]);
    useEffect(() => {
        yearRef.current = year;
    }, [year]);

    const {
        deviceOptions,
        deviceDialogOpen,
        setDeviceDialogOpen,
        deviceDialogMode,
        deviceDialogTarget,
        deviceDialogCreateData,
        deviceServerErrors,
        onDeviceSaveFailure,
        pendingBleDevice,
        removeConfirmOpen,
        repairConfirmOpen,
        restoreConfirmOpen,
        employeesDialogOpen,
        setEmployeesDialogOpen,
        preloadedEmployeeIds,
        setPreloadedEmployeeIds,
        cachedBleDevice,
        logDialogOpen,
        setLogDialogOpen,
        logDialogTitle,
        logContent,
        logDone,
        logEndRef,
        handleCreateDevice,
        handleEditDevice,
        handleDeviceSave,
        handleDeviceRestore,
        handleDeviceEditRestore,
        handleRemoveDevice,
        handleConfirmRemove,
        handleCancelRemove,
        handleRepairDevice,
        handleCancelRepair,
        handleConfirmRepair,
        handleDeviceEmployees,
        handleRestoreDevice,
        handleCancelRestore,
        handleConfirmRestore,
    } = useAttendanceDevices({
        page,
        ownerId: user?.id ?? null,
        currentDeviceIdRef,
        onCurrentDeviceRemoved: () => setDevice(null),
        enqueue,
        setBusyMode,
    });

    useEffect(() => {
        if (page !== 'ATTENDANCE') return;
        if (tab === 'RECORDS') setEnabled(false);
        else if (tab === 'LEAVES') setEnabled({ filter: { year: false } });
        else setEnabled({ filter: false });
        if (tab === 'LEAVES') setHintText('Search leaves…');
        if (tab === 'DEVICES') setHintText('Search devices…');
        setHistorySource(tab === 'LEAVES' ? 'LEAVES' : tab === 'DEVICES' ? 'DEVICES' : null);
        return () => setHistorySource(null);
    }, [page, tab, setEnabled, setHintText, setHistorySource]);

    useEffect(() => {
        return subscribeLeaveCreated((_leave, tempId) => {
            if (!tempId) return;
            pendingLeaveAdd.remove(tempId);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [subscribeLeaveCreated]);

    useLayoutEffect(() => {
        if (page !== 'ATTENDANCE') return;
        setAnimKey((k) => k + 1);
    }, [page]);

    const loadMonth = useCallback(
        (emp: Employee, dev: AttendanceDevice, m: number, y: number) => {
            const monthStart = dayjs(`${y}-${String(m).padStart(2, '0')}-01`);
            const start = monthStart.format('YYYY-MM-DD');
            const end = monthStart.endOf('month').format('YYYY-MM-DD');
            AttendanceService.listForEmployee(emp.id, { from: start, to: end, deviceId: dev.id })
                .then((data) => {
                    attendanceCacheRef.current.set(`${emp.id}:${dev.id}:${m}:${y}`, data);
                    startTransition(() => {
                        setRows(data.rows);
                        setAverages(data.averages);
                    });
                    if (ownerIdRef.current) void cacheAttendanceMonth(ownerIdRef.current, emp.id, dev.id, m, y, data);
                })
                .catch(() => enqueue({ message: 'Failed to load attendance' }));
        },
        [enqueue],
    );
    const loadMonthRef = useRef(loadMonth);
    useEffect(() => {
        loadMonthRef.current = loadMonth;
    }, [loadMonth]);

    const doFetch = useCallback(
        (emp: Employee, dev: AttendanceDevice, m: number, y: number) => {
            const cacheKey = `${emp.id}:${dev.id}:${m}:${y}`;
            const cached = attendanceCacheRef.current.get(cacheKey);
            if (cached) {
                setRows(cached.rows);
                setAverages(cached.averages);
                setAnimKey((k) => k + 1);
                return;
            }
            if (ownerIdRef.current) {
                getCachedAttendanceMonth(ownerIdRef.current, emp.id, dev.id, m, y).then((cachedMonth) => {
                    if (!cachedMonth || attendanceCacheRef.current.has(cacheKey)) return;
                    attendanceCacheRef.current.set(cacheKey, cachedMonth);
                    if (employeeRef.current?.id === emp.id && deviceRef.current?.id === dev.id) {
                        startTransition(() => {
                            setRows(cachedMonth.rows);
                            setAverages(cachedMonth.averages);
                            setAnimKey((k) => k + 1);
                        });
                    }
                });
            }
            loadMonth(emp, dev, m, y);
        },
        [loadMonth],
    );

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (page !== 'ATTENDANCE' || reconnectTick === 0) return;
        attendanceCacheRef.current.clear();
        if (employeeRef.current && deviceRef.current) {
            doFetch(employeeRef.current, deviceRef.current, monthRef.current, yearRef.current);
        }
    }, [page, reconnectTick, doFetch]);

    useEffect(() => {
        if (page !== 'ATTENDANCE') return;
        if (initializedRef.current) return;
        const storedDeviceId = scoped.get(ScopedKey.dialog.device, '');
        const dev = deviceOptions.find((d) => d.id === storedDeviceId) ?? deviceOptions[0];
        if (!dev) return;

        const navEmp = params.attendanceEmployee;
        if (navEmp) {
            initializedRef.current = true;
            setEmployee(navEmp);
            setDevice(dev);
            doFetch(navEmp, dev, month, year);
            return;
        }

        const emp = selfEmployee ?? (hasWriteAccess ? activeEmployees[0] : null);
        if (!emp) return;
        initializedRef.current = true;
        setEmployee(emp);
        setDevice(dev);
        doFetch(emp, dev, month, year);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, selfEmployee?.id, params.attendanceEmployee?.id, hasWriteAccess, deviceOptions, scoped, doFetch]);

    useEffect(() => {
        if (page !== 'ATTENDANCE') return;
        const navEmp = params.attendanceEmployee;
        const storedDeviceId = scoped.get(ScopedKey.dialog.device, '');
        const dev = deviceRef.current ?? deviceOptions.find((d) => d.id === storedDeviceId) ?? deviceOptions[0];
        if (!navEmp || !dev || employee?.id === navEmp.id) return;
        initializedRef.current = true;
        setEmployee(navEmp);
        setDevice(dev);
        const m = now.month() + 1;
        const y = now.year();
        setMonth(m);
        setYear(y);
        doFetch(navEmp, dev, m, y);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [params.attendanceEmployee?.id, deviceOptions, doFetch]);

    useEffect(() => {
        return subscribeEmployeeUpdated((updated) => {
            setEmployee((prev) => (prev?.id === updated.id ? { ...prev, ...updated } : prev));
        });
    }, [subscribeEmployeeUpdated]);

    useSocketEvents(
        {
            'attendance:records:create': ({ record }) => {
                const d = dayjs(record.checked_at);
                const recM = d.month() + 1;
                const recY = d.year();

                attendanceCacheRef.current.delete(`${record.employee_id}:${record.device_id}:${recM}:${recY}`);
                if (ownerIdRef.current)
                    void removeCachedAttendanceMonth(
                        ownerIdRef.current,
                        record.employee_id,
                        record.device_id,
                        recM,
                        recY,
                    );

                if (record.employee_id !== employeeRef.current?.id) return;
                if (record.device_id !== deviceRef.current?.id) return;
                if (recM !== monthRef.current || recY !== yearRef.current) return;
                const dateLabel = d.format('YYYY-MM-DD');
                const punch: AttendancePunch = { status: record.status, time: d.format('HH:mm') };
                setRows((prev) => {
                    const idx = prev.findIndex((r) => r.date === dateLabel);
                    if (idx !== -1) {
                        if (prev[idx].punches.length >= 4) return prev;
                        return prev.map((r, i) => (i === idx ? { ...r, punches: [...r.punches, punch] } : r));
                    }
                    const newRow: AttendanceDayRow = { date: dateLabel, punches: [punch] };
                    return [...prev, newRow].sort((a, b) => a.date.localeCompare(b.date));
                });

                const emp = employeeRef.current;
                const dev = deviceRef.current;
                if (emp && dev) loadMonthRef.current(emp, dev, recM, recY);
            },
        },
        [],
    );

    const handleApply = ({ employee: emp, device: dev, month: m, year: y }: FilterValues) => {
        setFilterOpen(false);
        if (!emp || !dev) return;
        setEmployee(emp);
        setDevice(dev);
        scoped.set(ScopedKey.dialog.device, dev.id);
        setMonth(m);
        setYear(y);
        doFetch(emp, dev, m, y);
    };

    const filteredLeaves = useMemo(() => {
        const targetId = hasWriteAccess ? employee?.id : user?.id;
        const base = targetId ? leaves.filter((l) => l.employee_id === targetId) : [];
        const q = query.trim().toLowerCase();
        const filtered = q
            ? base.filter((l) => {
                  const emp = getEmployeeById(l.employee_id);
                  return (
                      l.note.toLowerCase().includes(q) ||
                      (emp?.name ?? '').toLowerCase().includes(q) ||
                      (emp?.designation ?? '').toLowerCase().includes(q) ||
                      (emp?.department ?? '').toLowerCase().includes(q) ||
                      dayjs(l.date).format('MMMM YYYY').toLowerCase().includes(q)
                  );
              })
            : [...base];
        return filtered.sort((a, b) => b.date.localeCompare(a.date));
    }, [leaves, hasWriteAccess, employee?.id, user?.id, query, getEmployeeById]);

    const {
        leaves: reportLeaves,
        closures: reportClosures,
        holidays: reportHolidays,
        ready: calendarReady,
    } = useAttendanceCalendar(year);

    const displayRows = useMemo(
        () =>
            employee
                ? buildDisplayRows(
                      rows,
                      reportLeaves,
                      reportClosures,
                      reportHolidays,
                      weeks,
                      employee.id,
                      month,
                      year,
                      calendarReady,
                  )
                : [],
        [rows, reportLeaves, reportClosures, reportHolidays, calendarReady, weeks, employee, month, year],
    );

    const attendanceSummary = useMemo(() => summarizeAttendance(displayRows), [displayRows]);

    const leaveDialogEmployees = hasWriteAccess ? activeEmployees : selfEmployee ? [selfEmployee] : [];
    const leaveTargetEmployee = hasWriteAccess ? (employee ?? selfEmployee) : selfEmployee;

    const handleAddLeave = (entries: EmployeeLeave[]) => {
        if (entries.length === 0) return;
        setLeaveDialogOpen(false);
        setLeaveDialogInitialData(undefined);

        const nowTs = Date.now();
        const tempItems: LeaveItem[] = entries.map((entry, i) => ({
            id: `temp_leave_${nowTs + i}`,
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
                    enqueue({ message: 'Failed to create leave', immediate: true });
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
            },
        });
    };

    const handleModifyLeave = (id: string) => {
        const leave = leaves.find((l) => l.id === id);
        if (!leave) return;
        setLeaveModifyId(id);
        setLeaveDialogInitialData(toLeaveFormData(leave));
        setLeaveDialogOpen(true);
        setLeaveForceEnable(false);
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
                    enqueue({ message: 'Failed to update leave', immediate: true });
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

    const filterEmployee = hasWriteAccess ? (employee ?? selfEmployee) : selfEmployee;

    const monthLabel = dayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('MMMM YYYY');

    const handleDownload = useCallback(() => {
        if (!employee || rows.length === 0) return;
        const csv = buildAttendanceCsv(displayRows);
        const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }, [employee, rows.length, displayRows]);

    const managedDevices = useMemo(() => deviceOptions.filter((d) => d.id !== SYSTEM_DEVICE_ID), [deviceOptions]);

    const deviceQuery = query.trim().toLowerCase();
    const displayDevices = useMemo(
        () =>
            tab === 'DEVICES' && deviceQuery
                ? managedDevices.filter(
                      (d) =>
                          d.name.toLowerCase().includes(deviceQuery) ||
                          d.mac_address.toLowerCase().includes(deviceQuery) ||
                          d.serial_number.toLowerCase().includes(deviceQuery) ||
                          (findCountryForTimezone(d.timezone)?.name.toLowerCase().includes(deviceQuery) ?? false) ||
                          d.wifi_ssid.toLowerCase().includes(deviceQuery),
                  )
                : managedDevices,
        [tab, deviceQuery, managedDevices],
    );

    const placeholder =
        tab === 'RECORDS' && displayRows.length === 0
            ? {
                  show: true,
                  title: 'Nothing here yet',
                  readModeDescription: 'No attendance records for this period',
                  writeModeDescription: 'Tap + to create a report',
                  canWrite,
              }
            : tab === 'LEAVES' && filteredLeaves.length === 0
              ? {
                    show: true,
                    title: 'Nothing here yet',
                    readModeDescription: 'Once a leave is logged it will appear here',
                    writeModeDescription: 'Tap + to create a leave',
                    canWrite,
                }
              : tab === 'DEVICES' && displayDevices.length === 0
                ? {
                      show: true,
                      title: 'Nothing here yet',
                      readModeDescription: 'No devices have been added yet',
                      writeModeDescription: 'Tap + to create a device',
                      canWrite,
                  }
                : { show: false as const };

    return {
        tabs,
        tab,
        setTab,
        hasAttendance,
        canWrite,
        writeLocked,
        hasWriteAccess,
        placeholder,
        deviceOptions,
        filterOpen,
        setFilterOpen,
        handleApply,
        filterEmployee,
        device,
        month,
        year,
        activeEmployees,
        selfEmployee,
        handleCreateDevice,
        handleEditDevice,
        handleDeviceSave,
        handleRemoveDevice,
        handleRepairDevice,
        handleDeviceEmployees,
        handleRestoreDevice,
        removeConfirmOpen,
        handleCancelRemove,
        handleConfirmRemove,
        repairConfirmOpen,
        handleCancelRepair,
        handleConfirmRepair,
        restoreConfirmOpen,
        handleCancelRestore,
        handleConfirmRestore,
        logDialogOpen,
        setLogDialogOpen,
        logDialogTitle,
        logContent,
        logDone,
        logEndRef,
        leaveDialogOpen,
        setLeaveDialogOpen,
        leaveModifyId,
        setLeaveModifyId,
        leaveDialogInitialData: liveLeaveDialogInitialData,
        setLeaveDialogInitialData,
        leaveForceEnable,
        setLeaveForceEnable,
        leaveDialogEmployees,
        leaveTargetEmployee,
        leaves,
        closedWeekdays,
        closedDates,
        handleAddLeave,
        handleUpdateLeave,
        handleModifyLeave,
        handleRemoveLeave,
        pendingLeaveAddIds: pendingLeaveAdd.ids,
        filteredLeaves,
        employeesDialogOpen,
        setEmployeesDialogOpen,
        cachedBleDevice,
        preloadedEmployeeIds,
        setPreloadedEmployeeIds,
        deviceDialogOpen,
        setDeviceDialogOpen,
        deviceDialogMode,
        deviceDialogTarget,
        pendingBleDevice,
        deviceDialogCreateData,
        deviceServerErrors,
        onDeviceSaveFailure,
        handleDeviceRestore,
        handleDeviceEditRestore,
        employee,
        animKey,
        monthLabel,
        handleDownload,
        rows,
        displayRows,
        attendanceSummary,
        averages,
        displayDevices,
        managedDevices,
    };
}
