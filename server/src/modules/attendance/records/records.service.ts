import { redisRecord } from 'config/redisRecord.config';
import { jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { dominantClusterCenter } from 'util/kmeans.util';
import {
    ATTENDANCE_SUMMARY_KEY,
    ATTENDANCE_SUMMARY_PATTERN,
    ATTENDANCE_SUMMARY_ALL_PATTERN,
    ATTENDANCE_RANGE_KEY,
    ATTENDANCE_RANGE_PATTERN,
    ATTENDANCE_RANGE_ALL_PATTERN,
    KMEANS_AVG_K,
    REDIS_TTL,
} from './records.constants';
import { toZonedUTCDay, toZonedUTCDayEnd, toZonedDateKey, zonedDateParts, naiveLocalToUTC } from 'util/timezone.util';
import type {
    ListQuery,
    CreateEntry,
    AttendanceRecordWithDevice,
    ListAttendanceResult,
    DailySummary,
    SummarizeResult,
    ShapedAttendance,
} from './records.types';
import {
    createAttendanceRows,
    findAttendanceInRange,
    findAttendanceSummaryRows,
    findEmployeesBasic,
    findEmployeeBasic,
} from './records.model';
import { shapeAttendance } from './records.view';
import { findDevicesByIds } from 'modules/attendance/devices/devices.model';

import { ANALYZE_ALL_PATTERN } from 'modules/performance/analyze/analyze.constants';
import { dropCachedPattern } from 'util/cacheBuild.util';
import { fetchCachedDeviceBasic } from 'modules/attendance/devices/devices.cache';

const invalidateAnalyze = (employeeId: string): Promise<void> =>
    (
        require('modules/performance/analyze/analyze.service') as {
            invalidateAnalyze: (id: string) => Promise<void>;
        }
    ).invalidateAnalyze(employeeId);

export const invalidateAllAttendanceCaches = async (): Promise<void> => {
    await Promise.all([
        dropByPattern(ATTENDANCE_RANGE_ALL_PATTERN),
        dropByPattern(ATTENDANCE_SUMMARY_ALL_PATTERN),
        dropCachedPattern(ANALYZE_ALL_PATTERN),
    ]);
};

const loadRangeRecords = async (employeeId: string, from: Date, to: Date): Promise<AttendanceRecordWithDevice[]> => {
    const cacheKey = ATTENDANCE_RANGE_KEY(employeeId, from, to);

    const cached = await redisRecord.get(cacheKey);
    if (cached) return JSON.parse(cached) as AttendanceRecordWithDevice[];

    return singleFlight(cacheKey, async () => {
        const start = toZonedUTCDay(from);
        const end = toZonedUTCDayEnd(to);
        const rows = await findAttendanceInRange(employeeId, start, end);
        const shaped = rows.map((r) => ({ ...shapeAttendance(r), device: r.device }));
        await redisRecord.set(cacheKey, shaped, jitter(REDIS_TTL));
        return shaped;
    });
};

export const listAttendance = async (
    employeeId: string,
    { from, to, device_id }: ListQuery,
): Promise<ListAttendanceResult> => {
    const [records, { devices }] = await Promise.all([
        loadRangeRecords(employeeId, from, to),
        summarizeAttendance(employeeId, { from, to, deviceId: device_id }),
    ]);

    const deviceRecords = records.filter((r) => r.device.id === device_id);
    const deviceInfo = deviceRecords[0]?.device ?? (await fetchCachedDeviceBasic(device_id));
    if (!deviceInfo) throw err('Device could not be found.', 404);

    return {
        device: {
            id: deviceInfo.id,
            mac_address: deviceInfo.mac_address,
            records: deviceRecords.map(shapeAttendance),
            summary: devices.find((d) => d.id === device_id)?.summary ?? null,
        },
    };
};

const invalidateListCache = async (employeeId: string): Promise<void> => {
    await dropByPattern(ATTENDANCE_RANGE_PATTERN(employeeId));
};

export const invalidateEmployeeSummary = async (employeeId: string): Promise<void> => {
    await dropByPattern(ATTENDANCE_SUMMARY_PATTERN(employeeId));
};

export const createAttendanceBatch = async (entries: CreateEntry[]): Promise<ShapedAttendance[]> => {
    const employeeIds = [...new Set(entries.map((e) => e.employee_id))];
    const deviceIds = [...new Set(entries.map((e) => e.device_id))];

    const [employees, devices] = await Promise.all([findEmployeesBasic(employeeIds), findDevicesByIds(deviceIds)]);
    const employeeById = new Map(employees.map((e) => [e.id, e]));
    const deviceById = new Map(devices.map((d) => [d.id, d]));

    for (const entry of entries) {
        const employee = employeeById.get(entry.employee_id);
        if (!employee) throw err('Employee could not be found.', 404);
        if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        if (!deviceById.has(entry.device_id)) throw err('Device could not be found.', 404);
    }

    const rows = await createAttendanceRows(
        entries.map((e) => ({
            employee_id: e.employee_id,
            device_id: e.device_id,
            status: e.status,
            checked_at: naiveLocalToUTC(e.checked_at, deviceById.get(e.device_id)!.timezone),
        })),
    );

    await Promise.all(
        employeeIds.flatMap((employeeId) => [
            invalidateEmployeeSummary(employeeId),
            invalidateListCache(employeeId),
            invalidateAnalyze(employeeId),
        ]),
    );

    return rows.map(shapeAttendance);
};

export const summarizeAttendance = async (
    employeeId: string,
    { from, to, deviceId }: { from: Date; to: Date; deviceId?: string },
    useCache = true,
): Promise<SummarizeResult> => {
    if (!useCache) return buildAttendanceSummary(employeeId, from, to, deviceId);
    const cacheKey = ATTENDANCE_SUMMARY_KEY(employeeId, toZonedDateKey(from), toZonedDateKey(to), deviceId);
    const cached = await redisRecord.get(cacheKey);
    if (cached) return JSON.parse(cached) as SummarizeResult;

    return singleFlight(cacheKey, async () => {
        const result = await buildAttendanceSummary(employeeId, from, to, deviceId);
        await redisRecord.set(cacheKey, result, jitter(REDIS_TTL));
        return result;
    });
};

const buildAttendanceSummary = async (
    employeeId: string,
    from: Date,
    to: Date,
    deviceId?: string,
): Promise<SummarizeResult> => {
    const start = toZonedUTCDay(from);
    const end = toZonedUTCDayEnd(to);

    const [employee, records] = await Promise.all([
        findEmployeeBasic(employeeId),
        findAttendanceSummaryRows(employeeId, start, end, deviceId),
    ]);

    if (!employee) throw err('Employee could not be found.', 404);

    return {
        devices: groupAttendanceDays(records).map(({ days, ...device }) => ({
            ...device,
            summary: summarizeAttendanceDays(days),
        })),
    };
};

const MINUTE_MS = 60_000;

export interface AttendanceDay {
    checkIn: number;
    checkOut: number;
    workMinutes: number | null;
    breakMinutes: number | null;
}

const wallClockMinutes = (date: Date, timeZone?: string): number => {
    const { hour, minute, second } = zonedDateParts(date, timeZone);
    return hour * 60 + minute + second / 60 + date.getUTCMilliseconds() / MINUTE_MS;
};

const measureAttendanceDay = (entries: Date[], timeZone?: string): AttendanceDay => {
    const first = entries[0]!;
    const last = entries[entries.length - 1]!;
    const checkIn = wallClockMinutes(first, timeZone);
    const checkOut = wallClockMinutes(last, timeZone);
    if (last <= first) return { checkIn, checkOut, workMinutes: null, breakMinutes: null };

    let breakMs = 0;
    for (let i = 1; i + 1 < entries.length - 1; i += 2) {
        breakMs += entries[i + 1]!.getTime() - entries[i]!.getTime();
    }
    return {
        checkIn,
        checkOut,
        workMinutes: (last.getTime() - first.getTime() - breakMs) / MINUTE_MS,
        breakMinutes: breakMs / MINUTE_MS,
    };
};

export const groupAttendanceDays = (
    records: Awaited<ReturnType<typeof findAttendanceSummaryRows>>,
    timeZone?: string,
) => {
    const byDevice = new Map<string, { id: string; name: string; mac_address: string; byDate: Map<string, Date[]> }>();
    for (const r of records) {
        if (!byDevice.has(r.device.id)) {
            byDevice.set(r.device.id, {
                id: r.device.id,
                name: r.device.name,
                mac_address: r.device.mac_address,
                byDate: new Map(),
            });
        }
        const bucket = byDevice.get(r.device.id)!;
        const key = toZonedDateKey(r.checked_at, timeZone);
        if (!bucket.byDate.has(key)) bucket.byDate.set(key, []);
        bucket.byDate.get(key)!.push(r.checked_at);
    }

    return Array.from(byDevice.values(), ({ byDate, ...device }) => ({
        ...device,
        days: Array.from(byDate.values(), (entries) => measureAttendanceDay(entries, timeZone)),
    }));
};

export const summarizeAttendanceDays = (days: AttendanceDay[]): DailySummary => {
    const avg = (values: number[]): number =>
        dominantClusterCenter(values, KMEANS_AVG_K) ?? values.reduce((a, b) => a + b, 0) / values.length;
    const toHHMM = (minutes: number): string => {
        const rounded = Math.round(minutes) % (24 * 60);
        return `${String(Math.floor(rounded / 60)).padStart(2, '0')}:${String(rounded % 60).padStart(2, '0')}`;
    };
    const duration = (values: (number | null)[]) => {
        const present = values.filter((value) => value !== null);
        return present.length ? Math.round(avg(present)) : null;
    };
    return {
        avg_check_in_time: toHHMM(avg(days.map(({ checkIn }) => checkIn))),
        avg_check_out_time: toHHMM(avg(days.map(({ checkOut }) => checkOut))),
        avg_work_duration: duration(days.map(({ workMinutes }) => workMinutes)),
        avg_break_duration: duration(days.map(({ breakMinutes }) => breakMinutes)),
    };
};
