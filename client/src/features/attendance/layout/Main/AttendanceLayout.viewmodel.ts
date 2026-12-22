import { useSubmittedSearch } from 'providers/LayoutProvider/useSubmittedSearch';
import { filterTimetableLeaves } from 'features/timetables/shared/utility/timetableSearch';
import { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useStoredList } from 'hooks/useStoredList';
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
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import type {
    AttendanceDayRow,
    AttendancePunch,
    AttendanceDeviceOption,
} from 'features/attendance/shared/service/AttendanceService';
import type { FilterValues } from 'features/attendance/records/dialog/Filter';
import { useCalendarContext } from 'providers/CalendarProvider';
import { useLeaveEditor } from 'features/timetables/leave/hooks/useLeaveEditor';
import { useDialog } from 'components';
import { readTabId } from 'utils/tabs';
import {
    ATTENDANCE_RECORDS_STORE,
    attendanceMonthId,
    storeAttendanceMonth,
    updateAttendanceMonths,
    type StoredAttendanceMonth,
} from 'features/attendance/records/AttendanceRecords.cache';
import { TABS, buildDisplayRows, buildAttendanceCsv, summarizeAttendance } from './AttendanceLayout.model';
import { sortDevicesByName } from 'features/attendance/devices/deviceList.model';
import { toNameOrder, toTimeOrder } from 'utils/sortOrder';
import { useAttendanceDevices } from './useAttendanceDevices';
import { useDeviceSearch } from './useDeviceSearch';
import { useAttendanceCalendar } from './useAttendanceCalendar';
import { failureMessage } from 'services/apiClient';

const NO_ROWS: AttendanceDayRow[] = [];

const withPunch = (rows: AttendanceDayRow[], date: string, punch: AttendancePunch): AttendanceDayRow[] => {
    const index = rows.findIndex((row) => row.date === date);
    if (index === -1) return [...rows, { date, punches: [punch] }].sort((a, b) => a.date.localeCompare(b.date));
    if (rows[index]!.punches.length >= 4) return rows;
    return rows.map((row, i) => (i === index ? { ...row, punches: [...row.punches, punch] } : row));
};

const RECORDS_ORDER_TOGGLE = { list: 'disabled', search: 'disabled' } as const;

export function useAttendanceLayoutViewModel() {
    const { user } = useAuthContext();
    const { employees, subscribeEmployeeUpdated, getEmployeeById } = useEmployeeContext();
    const { page, params } = useNavigationContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('ATTENDANCE');
    const {
        query: draftQuery,
        onSearch,
        filters,
        register,
        applyRegisteredConfig,
        setEnabled,
        setHintText,
        setHistorySource,
    } = appBar.search;
    const { setFakeBusy } = appBar;
    const query = useSubmittedSearch(draftQuery, onSearch, setFakeBusy);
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

    const orderToggle = tab === 'RECORDS' ? RECORDS_ORDER_TOGGLE : tab === 'LEAVES' || tab === 'DEVICES';
    if (page === 'ATTENDANCE')
        register({
            searchEnabled: tab === 'LEAVES' || tab === 'DEVICES',
            orderToggle,
            alphabeticalSort: tab === 'DEVICES',
            hint: `Search ${tab === 'DEVICES' ? 'devices' : 'leaves'}…`,
        });

    const isFirstQueryRef = useRef(true);
    useEffect(() => {
        if (isFirstQueryRef.current) {
            isFirstQueryRef.current = false;
            return;
        }
        if (tab === 'LEAVES' || tab === 'DEVICES') setFakeBusy();
    }, [tab, setFakeBusy]);
    const filterDialog = useDialog<null>();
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
    const storedMonths = useStoredList<StoredAttendanceMonth>(user?.id ?? null, ATTENDANCE_RECORDS_STORE);
    const [reportId, setReportId] = useState<string | null>(null);
    const report = useMemo(() => storedMonths.find(({ id }) => id === reportId), [storedMonths, reportId]);
    const rows = report?.rows ?? NO_ROWS;
    const averages = report?.averages ?? null;
    const storedMonthsRef = useRef(storedMonths);
    useEffect(() => {
        storedMonthsRef.current = storedMonths;
    }, [storedMonths]);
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

    const deviceOrder = toNameOrder(filters.order);
    const shownDevicesRef = useRef<AttendanceDevice[]>([]);
    const deviceSearchRef = useRef<{ refresh: () => void; dropItem: (id: string) => void } | null>(null);
    const refreshDeviceSearch = useCallback(() => deviceSearchRef.current?.refresh(), []);
    const dropSearchedDevice = useCallback((id: string) => deviceSearchRef.current?.dropItem(id), []);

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
            setReportId(null);
        },
        onDevicesChanged: refreshDeviceSearch,
        onDeviceRemoved: dropSearchedDevice,
        shownDevicesRef,
        enqueue,
    });
    const { deviceOptions, reportDeviceOptions } = attendanceDevices;
    const deviceSearch = useDeviceSearch({
        ownerId: user?.id ?? null,
        active: page === 'ATTENDANCE' && tab === 'DEVICES' && hasWriteAccess,
        query,
        order: deviceOrder,
        devices: deviceOptions,
        enqueue,
    });
    useEffect(() => {
        deviceSearchRef.current = deviceSearch;
    });
    const preferredDeviceId = scoped.get(ScopedKey.dialog.device, SYSTEM_DEVICE_ID);
    const preferredDevice = reportDeviceOptions.find((candidate) => candidate.id === preferredDeviceId) ?? null;
    const preferredEmployeeId = scoped.get(ScopedKey.dialog.attendance.employee, '');
    const preferredEmployee =
        hasWriteAccess && preferredEmployeeId
            ? (activeEmployees.find((candidate) => candidate.id === preferredEmployeeId) ?? null)
            : selfEmployee;

    useEffect(() => {
        if (page !== 'ATTENDANCE') return;
        applyRegisteredConfig();
        setEnabled({ search: tab !== 'RECORDS', orderToggle });
        if (tab === 'LEAVES') setHintText('Search leaves…');
        if (tab === 'DEVICES') setHintText('Search devices…');
        setHistorySource(tab === 'LEAVES' ? 'LEAVES' : tab === 'DEVICES' ? 'DEVICES' : null);
        return () => setHistorySource(null);
    }, [page, tab, orderToggle, applyRegisteredConfig, setEnabled, setHintText, setHistorySource]);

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
                    if (request !== reportRequestRef.current || owner !== ownerIdRef.current || !owner) return;
                    void storeAttendanceMonth(owner, attendanceMonthId(emp.id, dev.id, m, y), data);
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
            const id = attendanceMonthId(emp.id, dev.id, m, y);
            setReportId(id);
            if (storedMonthsRef.current.some((month) => month.id === id)) setAnimKey((k) => k + 1);
            loadMonth(emp, dev, m, y, request);
        },
        [loadMonth],
    );

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (page !== 'ATTENDANCE' || reconnectTick === 0) return;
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

                const owner = ownerIdRef.current;
                if (!owner) return;
                const id = attendanceMonthId(record.employee_id, record.device_id, recM, recY);
                const isShown =
                    record.employee_id === employeeRef.current?.id &&
                    record.device_id === deviceRef.current?.id &&
                    recM === monthRef.current &&
                    recY === yearRef.current;
                const dateLabel = d.format('YYYY-MM-DD');
                const punch: AttendancePunch = { status: record.status, time: d.format('HH:mm') };
                void updateAttendanceMonths(owner, (months) =>
                    isShown
                        ? months.map((month) =>
                              month.id === id ? { ...month, rows: withPunch(month.rows, dateLabel, punch) } : month,
                          )
                        : months.filter((month) => month.id !== id),
                );
                if (!isShown) return;

                const emp = employeeRef.current;
                const dev = deviceRef.current;
                if (emp && dev) loadMonthRef.current(emp, dev, recM, recY, ++reportRequestRef.current);
            },
        },
        [],
    );

    const handleApply = ({ employee: emp, device: dev, month: m, year: y }: FilterValues, close: () => void) => {
        close();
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

    const filteredLeaves = useMemo(
        () =>
            filterTimetableLeaves(
                leaves.filter(({ employee_id }) => employee_id === user?.id),
                query,
                toTimeOrder(filters.order),
                getEmployeeById,
            ),
        [leaves, user?.id, query, getEmployeeById, filters.order],
    );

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

    const leaveDialogEmployees = selfEmployee ? [selfEmployee] : [];

    const filterEmployee = hasWriteAccess ? (employee ?? preferredEmployee) : selfEmployee;
    const filterDevice =
        (device && reportDeviceOptions.find(({ id }) => id === device.id)) ?? device ?? preferredDevice;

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
        () =>
            sortDevicesByName(
                deviceOptions.filter((d) => d.id !== SYSTEM_DEVICE_ID),
                deviceOrder,
            ),
        [deviceOptions, deviceOrder],
    );

    const displayDevices = deviceSearch.searching ? deviceSearch.items : managedDevices;
    useEffect(() => {
        shownDevicesRef.current = displayDevices;
    }, [displayDevices]);
    const deviceServerPage = deviceSearch.searching
        ? { hasNextPage: deviceSearch.hasNextPage, onLoadMore: deviceSearch.loadMore }
        : undefined;
    const devicePaginationResetKey = JSON.stringify([tab, query, filters.order]);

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
        filterDialog,
        handleApply,
        filterEmployee,
        filterDevice,
        month,
        year,
        activeEmployees,
        selfEmployee,
        leaveDialogEmployees,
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
        deviceServerPage,
        devicePaginationResetKey,
    };
}
