import dayjsCore from 'dayjs';
import type { ConfigType, Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

export const TIMEZONE = import.meta.env.VITE_TIMEZONE || 'UTC';
dayjsCore.extend(utc);
dayjsCore.extend(timezone);
dayjsCore.tz.setDefault(TIMEZONE);

function zonedDayjs(...args: unknown[]) {
    const [input] = args;
    if (typeof input === 'string' && /(Z|[+-]\d{2}:?\d{2})$/.test(input)) {
        return dayjsCore(input).tz(TIMEZONE);
    }
    const tz = dayjsCore.tz as (...tzArgs: unknown[]) => Dayjs;
    return tz(...args);
}

Object.assign(zonedDayjs, dayjsCore);

export function combineDateAndTime(date: Dayjs, time: string): string {
    return zonedDayjs(`${date.format('YYYY-MM-DD')}T${time}:00`).toISOString();
}

export const searchDateTokens = (date: ConfigType): string => zonedDayjs(date).format('dddd MMMM D');

export const formatShortDate = (date: ConfigType): string => zonedDayjs(date).format('ddd MMM D, YYYY');

export const isToday = (date: Dayjs | null): boolean => !!date && date.isSame(zonedDayjs(), 'day');

export function getAvailableTimeOptions<T extends { value: string; label: string }>(
    options: readonly T[],
    date: Dayjs | null,
    now: Dayjs,
): T[] {
    return isToday(date) ? options.filter((o) => Number(o.value.slice(0, 2)) > now.hour()) : [...options];
}

export const getPastPlanningFloor = () => zonedDayjs('2026-01-01');

export function getPlanningDateRange(isBlocked?: (date: Dayjs) => boolean): { minDate: Dayjs; maxDate: Dayjs } {
    const today = zonedDayjs().startOf('day');
    const floor = getPastPlanningFloor();
    let minDate = today.subtract(1, 'day');
    while (!minDate.isBefore(floor, 'day') && isBlocked?.(minDate)) minDate = minDate.subtract(1, 'day');
    if (isBlocked && minDate.isBefore(floor, 'day')) minDate = today;
    return { minDate, maxDate: today.add(2, 'month').endOf('month') };
}

export function getDateDialogRange(): { minDate: Dayjs; maxDate: Dayjs } {
    return { minDate: zonedDayjs().add(1, 'day'), maxDate: zonedDayjs().add(7, 'day') };
}

export function formatCountdown(ms: number): string {
    if (ms <= 0) return '0:00';
    const totalSecs = Math.ceil(ms / 1000);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
}

export default zonedDayjs as typeof dayjsCore;
