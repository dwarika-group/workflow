import { err } from 'util/errors.util';
import { dropCachedPattern, readCached } from 'util/cacheBuild.util';
import { cacheAsideItems } from 'util/list.util';
import { toZonedUTCDay, toZonedUTCDayEnd, toZonedDateKey, naiveLocalToUTC } from 'util/timezone.util';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { ANALYZE_ALL_PATTERN } from 'modules/performance/analyze/analyze.constants';
import { findDevicesByIds } from 'modules/attendance/devices/devices.model';
import { fetchCachedDevice } from 'modules/attendance/devices/devices.cache';
import {
    ATTENDANCE_RECORD_ITEM_KEY,
    ATTENDANCE_RECORDS_LIST_KEY,
    ATTENDANCE_RECORDS_LIST_PATTERN,
    ATTENDANCE_RECORDS_ALL_PATTERN,
    ATTENDANCE_SUMMARY_KEY,
    ATTENDANCE_SUMMARY_PATTERN,
} from './records.constants';
import type {
    ListQuery,
    CreateEntry,
    AttendanceRecordWithDevice,
    ListAttendanceResult,
    SummarizeResult,
    ShapedAttendance,
} from './records.types';
import {
    createAttendanceRows,
    findAttendanceByIds,
    findAttendanceInRange,
    findAttendanceSummaryRows,
    findEmployeesBasic,
    findEmployeeBasic,
} from './records.model';
import type { AttendanceRowWithDevice } from './records.model';
import { shapeAttendance } from './records.view';
import { groupAttendanceDays, summarizeAttendanceDays } from './records.summary';

export const invalidateAllAttendanceCaches = async (): Promise<void> => {
    await Promise.all([dropCachedPattern(ATTENDANCE_RECORDS_ALL_PATTERN), dropCachedPattern(ANALYZE_ALL_PATTERN)]);
};

export const invalidateEmployeeSummary = (employeeId: string): Promise<void> =>
    dropCachedPattern(ATTENDANCE_SUMMARY_PATTERN(employeeId));

const invalidateEmployeeRecords = (employeeId: string): Promise<void> =>
    dropCachedPattern(ATTENDANCE_RECORDS_LIST_PATTERN(employeeId));

export const invalidateEmployeesAttendance = async (employeeIds: readonly string[]): Promise<void> => {
    await Promise.all(
        employeeIds.flatMap((employeeId) => [invalidateEmployeeRecords(employeeId), invalidateAnalyze(employeeId)]),
    );
};

const shapeRecordWithDevice = (row: AttendanceRowWithDevice): AttendanceRecordWithDevice => ({
    ...shapeAttendance(row),
    device: row.device,
});

const loadRangeRecords = (employeeId: string, from: Date, to: Date): Promise<AttendanceRecordWithDevice[]> =>
    cacheAsideItems({
        idsKey: ATTENDANCE_RECORDS_LIST_KEY(employeeId, toZonedDateKey(from), toZonedDateKey(to)),
        itemKey: ATTENDANCE_RECORD_ITEM_KEY,
        rebuild: () => findAttendanceInRange(employeeId, toZonedUTCDay(from), toZonedUTCDayEnd(to)),
        fetchMissing: findAttendanceByIds,
        shape: shapeRecordWithDevice,
    });

export const listAttendance = async (
    employeeId: string,
    { from, to, device_id }: ListQuery,
): Promise<ListAttendanceResult> => {
    const [records, { devices }] = await Promise.all([
        loadRangeRecords(employeeId, from, to),
        summarizeAttendance(employeeId, { from, to, deviceId: device_id }),
    ]);

    const deviceRecords = records.filter((r) => r.device.id === device_id);
    const deviceInfo = deviceRecords[0]?.device ?? (await fetchCachedDevice(device_id));
    if (!deviceInfo) throw err('Device could not be found.', 404);

    return {
        device: {
            id: deviceInfo.id,
            records: deviceRecords.map(shapeAttendance),
            summary: devices.find((d) => d.id === device_id)?.summary ?? null,
        },
    };
};

export const createAttendanceBatch = async (entries: CreateEntry[]): Promise<ShapedAttendance[]> => {
    const employeeIds = [...new Set(entries.map((e) => e.employee_id))];
    const deviceIds = [...new Set(entries.map((e) => e.device_id))];

    const [employees, devices] = await Promise.all([findEmployeesBasic(employeeIds), findDevicesByIds(deviceIds)]);
    const employeeById = new Map(employees.map((e) => [e.id, e]));
    const deviceById = new Map(devices.map((d) => [d.id, d]));

    for (const entry of entries) {
        const employee = employeeById.get(entry.employee_id);
        if (!employee) throw err('Employee no longer exists.', 409);
        if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        if (!deviceById.has(entry.device_id)) throw err('Device no longer exists.', 409);
    }

    const rows = await createAttendanceRows(
        entries.map((e) => ({
            employee_id: e.employee_id,
            device_id: e.device_id,
            status: e.status,
            checked_at: naiveLocalToUTC(e.checked_at, deviceById.get(e.device_id)!.timezone),
        })),
    );

    await invalidateEmployeesAttendance(employeeIds);

    return rows.map(shapeAttendance);
};

const buildAttendanceSummary = async (
    employeeId: string,
    from: Date,
    to: Date,
    deviceId?: string,
): Promise<SummarizeResult> => {
    const [employee, records] = await Promise.all([
        findEmployeeBasic(employeeId),
        findAttendanceSummaryRows(employeeId, toZonedUTCDay(from), toZonedUTCDayEnd(to), deviceId),
    ]);

    if (!employee) throw err('Employee could not be found.', 404);

    return {
        devices: groupAttendanceDays(records).map(({ days, ...device }) => ({
            ...device,
            summary: summarizeAttendanceDays(days),
        })),
    };
};

export const summarizeAttendance = (
    employeeId: string,
    { from, to, deviceId }: { from: Date; to: Date; deviceId?: string },
    useCache = true,
): Promise<SummarizeResult> =>
    useCache
        ? readCached(ATTENDANCE_SUMMARY_KEY(employeeId, toZonedDateKey(from), toZonedDateKey(to), deviceId), () =>
              buildAttendanceSummary(employeeId, from, to, deviceId),
          )
        : buildAttendanceSummary(employeeId, from, to, deviceId);
