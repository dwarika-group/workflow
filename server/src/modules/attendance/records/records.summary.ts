import { dominantClusterCenter } from 'util/kmeans.util';
import { toZonedDateKey, zonedDateParts } from 'util/timezone.util';
import { KMEANS_AVG_K } from './records.constants';
import type { findAttendanceSummaryRows } from './records.model';
import type { DailySummary } from './records.types';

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
