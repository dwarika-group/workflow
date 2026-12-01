export const TIMEZONE = process.env.TIMEZONE || 'UTC';

export interface ZonedDateParts {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
}

export const zonedDateParts = (date: string | number | Date): ZonedDateParts => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: TIMEZONE,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date(date));
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
    return {
        year: get('year'),
        month: get('month'),
        day: get('day'),
        hour: get('hour'),
        minute: get('minute'),
        second: get('second'),
    };
};

export const toUTCDateOnly = (date: Date): Date => {
    const day = new Date(date);
    day.setUTCHours(0, 0, 0, 0);
    return day;
};

export const toZonedUTCDay = (date: string | number | Date): Date => {
    const { year, month, day } = zonedDateParts(date);
    return new Date(Date.UTC(year, month - 1, day));
};

export const previousZonedDay = (): Date => {
    const day = toZonedUTCDay(new Date());
    day.setUTCDate(day.getUTCDate() - 1);
    return day;
};

export const getPastPlanningFloor = (): Date => new Date(Date.UTC(2026, 0, 1));

export async function isLatestEligiblePastDate(
    date: Date,
    today: Date,
    isBlocked: (day: Date) => boolean | Promise<boolean>,
): Promise<boolean> {
    if (date < getPastPlanningFloor() || date >= today) return false;
    const candidate = new Date(today);
    candidate.setUTCDate(candidate.getUTCDate() - 1);
    while (candidate >= date) {
        if (!(await isBlocked(candidate))) return candidate.getTime() === date.getTime();
        candidate.setUTCDate(candidate.getUTCDate() - 1);
    }
    return false;
}

export const toZonedUTCDayEnd = (date: string | number | Date): Date =>
    new Date(toZonedUTCDay(date).getTime() + 24 * 60 * 60 * 1000 - 1);

export const toZonedDateKey = (date: string | number | Date): string => toZonedUTCDay(date).toISOString().slice(0, 10);

export const isZonedMidnightHour = (): boolean => zonedDateParts(new Date()).hour === 0;

export const getZonedYear = (date: string | number | Date = new Date()): number => zonedDateParts(date).year;

export const getZonedMinutesSinceMidnight = (date: string | number | Date = new Date()): number => {
    const { hour, minute } = zonedDateParts(date);
    return hour * 60 + minute;
};

const zonedOffsetMinutes = (date: Date): number => {
    const { year, month, day, hour, minute, second } = zonedDateParts(date);
    const asUTC = Date.UTC(year, month - 1, day, hour, minute, second);
    return (asUTC - date.getTime()) / 60000;
};

export const zonedDateAtMinutes = (dateOnly: string | number | Date, minutesSinceMidnight: number): Date => {
    const { year, month, day } = zonedDateParts(dateOnly);
    const naiveUTC = Date.UTC(year, month - 1, day, 0, minutesSinceMidnight);
    const offsetMinutes = zonedOffsetMinutes(new Date(naiveUTC));
    return new Date(naiveUTC - offsetMinutes * 60000);
};

export const nextZonedMidnight = (from: Date = new Date()): Date => {
    const { year, month, day } = zonedDateParts(from);
    const midnight = new Date(Date.UTC(year, month - 1, day + 1));
    return fromZonedWallClock(midnight);
};

export const isWithinWorkingHours = (
    startTime: string,
    workingHours: number,
    date: string | number | Date = new Date(),
): boolean => {
    const [startHour, startMin] = startTime.split(':').map(Number) as [number, number];
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = startMinutes + workingHours * 60;
    const nowMinutes = getZonedMinutesSinceMidnight(date);
    return nowMinutes >= startMinutes && nowMinutes < endMinutes;
};

export const zonedUtcOffsetMinutes = (timeZone: string, date: Date = new Date()): number => {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value);
    const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return Math.round((asUTC - date.getTime()) / 60000);
};

export const parseUtcOffset = (offset: string | null | undefined): number => {
    const m = /^([+-])(\d{2}):(\d{2})$/.exec(offset ?? '+00:00');
    if (!m) return 0;
    const sign = m[1] === '+' ? 1 : -1;
    return sign * (parseInt(m[2]!, 10) * 60 + parseInt(m[3]!, 10));
};

const NAIVE_TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/;

export const naiveLocalToUTC = (naive: string, timeZone: string | null | undefined): Date => {
    const m = NAIVE_TIMESTAMP_RE.exec(naive);
    if (!m) return new Date(naive);
    const [, year, month, day, hour, minute, second] = m;
    const naiveUTC = Date.UTC(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute),
        Number(second),
    );
    const offsetMinutes = zonedUtcOffsetMinutes(timeZone ?? 'UTC', new Date(naiveUTC));
    return new Date(naiveUTC - offsetMinutes * 60000);
};

export const toNaiveZonedTimestamp = (date: string | number | Date): string => {
    const { year, month, day, hour, minute, second } = zonedDateParts(date);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}`;
};

// Interpret the UTC fields of this date as local clock fields in the application's time zone.
export const fromZonedWallClock = (wallClock: Date): Date => {
    const wallTime = wallClock.getTime();
    const minute = 60_000;
    const day = 24 * 60 * minute;
    const before = zonedUtcOffsetMinutes(TIMEZONE, new Date(wallTime - day));
    const after = zonedUtcOffsetMinutes(TIMEZONE, new Date(wallTime + day));
    const local = wallClock.toISOString().slice(0, 19);

    const first = new Date(wallTime - before * minute);
    if (before === after || toNaiveZonedTimestamp(first) === local) return first;

    const second = new Date(wallTime - after * minute);
    return toNaiveZonedTimestamp(second) === local ? second : first;
};
