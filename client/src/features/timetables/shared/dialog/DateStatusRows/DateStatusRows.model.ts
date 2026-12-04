import type { Dayjs } from 'dayjs';

export function getAvailableRangeDates(first: Dayjs, last: Dayjs, isAvailable: (day: Dayjs) => boolean): Dayjs[] {
    if (!first.isValid() || !last.isValid() || !isAvailable(first) || !isAvailable(last)) return [];

    const [start, end] = first.isAfter(last, 'day') ? [last, first] : [first, last];
    const dates: Dayjs[] = [];
    for (let day = start; !day.isAfter(end, 'day'); day = day.add(1, 'day')) {
        if (isAvailable(day)) dates.push(day);
    }
    return dates;
}
