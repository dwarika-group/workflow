import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import dayjs from 'utils/dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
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
    AttendanceDeviceOption,
} from 'features/attendance/shared/service/AttendanceService';
import type { FilterValues } from 'features/attendance/records/dialog/Filter';
import { findCountryForTimezone } from 'features/attendance/devices/dialog/Device';
import { useCalendarContext } from 'providers/CalendarProvider';
import { useLeaveEditor } from 'features/timetables/leave/hooks/useLeaveEditor';
import { readTabId } from 'utils/tabs';
import {
    getCachedAttendanceMonth,
    cacheAttendanceMonth,
    removeCachedAttendanceMonth,
} from 'features/attendance/records/AttendanceRecords.cache';
import { TABS, buildDisplayRows, buildAttendanceCsv, summarizeAttendance } from './AttendanceLayout.model';
import { sortDevicesByName } from 'features/attendance/devices/deviceList.model';
import { useAttendanceDevices } from './useAttendanceDevices';
import { useAttendanceCalendar } from './useAttendanceCalendar';
import { failureMessage } from 'services/apiClient';

export function useAttendanceLayoutViewModel() {
    const { user } = useAuthContext();
    const { employees, subscribeEmployeeUpdated, getEmployeeById } = useEmployeeContext();
    const { page, params } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('ATTENDANCE');
    const { query, filters, register, setEnabled, setHintText, setHistorySource } = appBar.search;
    const { setBusyMode, setFakeBusy } = appBar;
    const { canRead: hasAttendance, canWrite: hasWriteAccess } = useModulePermission('ATTENDANCE');
    const { canWrite, writeLocked } = useModuleMode('ATTENDANCE');

    const { leaves, weeks, closedDates, closedWeekdays } = useCalendarContext();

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
        () =>
            TABS.map((t) =>
                'requiresWrite' in t && t.requiresWrite ? { ...t, hidden: !canWrite, disabled: writeLocked } : t,
            ),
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
    const [device, setDevice] = useState<AttendanceDeviceOption | null>(null);
    const [month, setMonth] = useState(() => {
        const saved = Number(scoped.get(ScopedKey.dialog.attendance.month, ''));
        return Number.isInteger(saved) && saved >= 1 && saved <= 12 ? saved : now.month() + 1;
    });
    const [year, setYear] = useState(() => {
        const saved = Number(scoped.get(ScopedKey.dialog.attendance.year, ''));
        return Number.isInteger(saved) && saved > 0 && saved <= now.year() ? saved : now.year();
    });
    const [rows, setRows] = useState<AttendanceDayRow[]>([]);
    const [averages, setAverages] = useState<AttendanceAverages | null>(null);
    const [animKey, setAnimKey] = useState(0);

    const leaveEditor = useLeaveEditor();

    const initializedRef = useRef(false);
    const handledNavigationRef = useRef<Employee | undefined>(undefined);
    const employeeRef = useRef(employee);
    const deviceRef = useRef(device);
    const currentDeviceIdRef = useRef<string | null>(device?.id ?? null);
    const monthRef = useRef(month);
    const yearRef = useRef(year);
    const reportRequestRef = useRef(0);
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

    const attendanceDevices = useAttendanceDevices({
        page,
        canManageDevices: hasWriteAccess,
        ownerId: user?.id ?? null,
        currentDeviceIdRef,
        onCurrentDeviceRemoved: () => {
            reportRequestRef.current++;
            initializedRef.current = false;
            deviceRef.current = null;
            currentDeviceIdRef.current = null;
            setDevice(null);
            setRows([]);
            setAverages(null);
        },
        enqueue,
        setBusyMode,
    });
    const { deviceOptions, reportDeviceOptions } = attendanceDevices;
    const preferredDeviceId = scoped.get(ScopedKey.dialog.device, SYSTEM_DEVICE_ID);
    const preferredDevice = reportDeviceOptions.find((candidate) => candidate.id === preferredDeviceId) ?? null;
    const preferredEmployeeId = scoped.get(ScopedKey.dialog.attendance.employee, '');
    const preferredEmployee =
        hasWriteAccess && preferredEmployeeId
            ? (activeEmployees.find((candidate) => candidate.id === preferredEmployeeId) ?? null)
            : selfEmployee;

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

    useLayoutEffect(() => {
        if (page !== 'ATTENDANCE') return;
        setAnimKey((k) => k + 1);
    }, [page]);

    const loadMonth = useCallback(
        (emp: Employee, dev: AttendanceDeviceOption, m: number, y: number, request: number) => {
            const owner = ownerIdRef.current;
            const monthStart = dayjs(`${y}-${String(m).padStart(2, '0')}-01`);
            const start = monthStart.format('YYYY-MM-DD');
            const end = monthStart.endOf('month').format('YYYY-MM-DD');
            AttendanceService.listForEmployee(emp.id, { from: start, to: end, deviceId: dev.id })
                .then((data) => {
                    if (request !== reportRequestRef.current || owner !== ownerIdRef.current) return;
                    attendanceCacheRef.current.set(`${emp.id}:${dev.id}:${m}:${y}`, data);
                    startTransition(() => {
                        setRows(data.rows);
                        setAverages(data.averages);
                    });
                    if (owner) void cacheAttendanceMonth(owner, emp.id, dev.id, m, y, data);
                })
                .catch((error) => {
                    if (request === reportRequestRef.current) {
                        enqueue({ message: failureMessage(error, 'Failed to load attendance') });
                    }
                });
        },
        [enqueue],
    );
    const loadMonthRef = useRef(loadMonth);
    useEffect(() => {
        loadMonthRef.current = loadMonth;
    }, [loadMonth]);

    const doFetch = useCallback(
        (emp: Employee, dev: AttendanceDeviceOption, m: number, y: number) => {
            const request = ++reportRequestRef.current;
            const owner = ownerIdRef.current;
            const cacheKey = `${emp.id}:${dev.id}:${m}:${y}`;
            const cached = attendanceCacheRef.current.get(cacheKey);
            setRows(cached?.rows ?? []);
            setAverages(cached?.averages ?? null);
            if (cached) setAnimKey((k) => k + 1);
            if (!cached && owner) {
                void getCachedAttendanceMonth(owner, emp.id, dev.id, m, y).then((cachedMonth) => {
                    if (
                        !cachedMonth ||
                        attendanceCacheRef.current.has(cacheKey) ||
                        request !== reportRequestRef.current
                    )
                        return;
                    attendanceCacheRef.current.set(cacheKey, cachedMonth);
                    startTransition(() => {
                        setRows(cachedMonth.rows);
                        setAverages(cachedMonth.averages);
                    });
                });
            }
            loadMonth(emp, dev, m, y, request);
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

    const navigationEmployee = params.attendanceEmployee;
    useEffect(() => {
        if (page !== 'ATTENDANCE') return;
        if (!navigationEmployee) handledNavigationRef.current = undefined;
        const navigationPending = !!navigationEmployee && navigationEmployee !== handledNavigationRef.current;
        if (!navigationPending && initializedRef.current) return;

        const emp = navigationPending ? navigationEmployee : (employeeRef.current ?? preferredEmployee);
        const dev = deviceRef.current ?? preferredDevice;
        if (!emp || !dev) return;

        initializedRef.current = true;
        handledNavigationRef.current = navigationEmployee;
        setEmployee(emp);
        setDevice(dev);
        doFetch(emp, dev, month, year);
    }, [page, navigationEmployee, preferredEmployee, preferredDevice, month, year, doFetch]);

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
                if (emp && dev) loadMonthRef.current(emp, dev, recM, recY, ++reportRequestRef.current);
            },
        },
        [],
    );

    const handleApply = ({ employee: emp, device: dev, month: m, year: y }: FilterValues) => {
        setFilterOpen(false);
        if (!emp || !dev) return;
        initializedRef.current = true;
        handledNavigationRef.current = navigationEmployee;
        employeeRef.current = emp;
        deviceRef.current = dev;
        currentDeviceIdRef.current = dev.id;
        monthRef.current = m;
        yearRef.current = y;
        setEmployee(emp);
        setDevice(dev);
        scoped.set(ScopedKey.dialog.device, dev.id);
        scoped.set(ScopedKey.dialog.attendance.employee, emp.id);
        scoped.set(ScopedKey.dialog.attendance.month, String(m));
        scoped.set(ScopedKey.dialog.attendance.year, String(y));
        setMonth(m);
        setYear(y);
        doFetch(emp, dev, m, y);
    };

    const filteredLeaves = useMemo(() => {
        const targetId = hasWriteAccess ? employee?.id : user?.id;
        const base = targetId ? leaves.filter((l) => l.employee_id === targetId) : [];
        const keywords = searchKeywords(query);
        const filtered = keywords.length
            ? base.filter((l) => {
                  const emp = getEmployeeById(l.employee_id);
                  return matchesSearch(
                      keywords,
                      l.note,
                      emp?.name,
                      emp?.designation,
                      emp?.department,
                      dayjs(l.date).format('MMMM YYYY'),
                  );
              })
            : [...base];
        return filtered.sort((a, b) =>
            filters.order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
        );
    }, [leaves, hasWriteAccess, employee?.id, user?.id, query, getEmployeeById, filters.order]);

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

    const filterEmployee = hasWriteAccess ? (employee ?? preferredEmployee) : selfEmployee;
    const filterDevice = device ?? preferredDevice;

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

    const managedDevices = useMemo(
        () => sortDevicesByName(deviceOptions.filter((d) => d.id !== SYSTEM_DEVICE_ID)),
        [deviceOptions],
    );

    const deviceKeywords = useMemo(() => searchKeywords(query), [query]);
    const displayDevices = useMemo(
        () =>
            tab === 'DEVICES' && deviceKeywords.length
                ? managedDevices.filter((d) =>
                      matchesSearch(
                          deviceKeywords,
                          d.name,
                          d.mac_address,
                          d.serial_number,
                          findCountryForTimezone(d.timezone)?.name,
                          d.wifi_ssid,
                      ),
                  )
                : managedDevices,
        [tab, deviceKeywords, managedDevices],
    );

    const placeholder =
        tab === 'RECORDS' && displayRows.length === 0
            ? {
                  show: true,
                  title: 'Nothing here yet',
                  readModeDescription: 'Records will appear here',
                  writeModeDescription: 'Tap + to create a report',
                  canWrite,
              }
            : tab === 'LEAVES' && filteredLeaves.length === 0
              ? {
                    show: true,
                    title: 'Nothing here yet',
                    readModeDescription: 'Leaves will appear here',
                    writeModeDescription: 'Tap + to create a leave',
                    canWrite,
                }
              : tab === 'DEVICES' && displayDevices.length === 0
                ? {
                      show: true,
                      title: 'Nothing here yet',
                      readModeDescription: 'Devices will appear here',
                      writeModeDescription: 'Tap + to create a device',
                      canWrite,
                  }
                : { show: false as const };

    return {
        ...attendanceDevices,
        ...leaveEditor,
        tabs,
        tab,
        setTab,
        hasAttendance,
        canWrite,
        writeLocked,
        hasWriteAccess,
        placeholder,
        filterOpen,
        setFilterOpen,
        handleApply,
        filterEmployee,
        filterDevice,
        month,
        year,
        activeEmployees,
        selfEmployee,
        leaveDialogInitialData: leaveEditor.liveLeaveDialogInitialData,
        leaveDialogEmployees,
        leaveTargetEmployee,
        leaves,
        closedWeekdays,
        closedDates,
        filteredLeaves,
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
