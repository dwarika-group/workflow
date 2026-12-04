import type { Dayjs } from 'dayjs';

export const MAX_TIMETABLE_DATES = 30;

export function getAvailableRangeDates(first: Dayjs, last: Dayjs, isAvailable: (day: Dayjs) => boolean): Dayjs[] {
    if (!first.isValid() || !last.isValid() || !isAvailable(first) || !isAvailable(last)) return [];

    const [start, end] = first.isAfter(last, 'day') ? [last, first] : [first, last];
    const dates: Dayjs[] = [];
    for (let day = start; !day.isAfter(end, 'day'); day = day.add(1, 'day')) {
        if (isAvailable(day)) dates.push(day);
    }
    return dates;
}

export function exceedsRangeCapacity(
    first: Dayjs,
    last: Dayjs,
    positions: ReadonlyMap<string, number>,
    remaining: number,
): boolean {
    const start = positions.get(first.format('YYYY-MM-DD'));
    const end = positions.get(last.format('YYYY-MM-DD'));
    return start === undefined || end === undefined || Math.abs(end - start) + 1 > remaining;
}
