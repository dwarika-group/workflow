import dayjs from 'utils/dayjs';
import type { WeekItem } from 'features/timetables/shared';

export function expandClosedWeekdays(weeks: WeekItem[], year: number): Set<string> {
    const closedDays = new Set(weeks.filter((w) => w.status === 'CLOSED').map((w) => w.day));
    if (closedDays.size === 0) return new Set();
    const result = new Set<string>();
    let date = dayjs(`${year}-01-01`);
    while (date.year() === year) {
        if (closedDays.has(date.day())) result.add(date.format('YYYY-MM-DD'));
        date = date.add(1, 'day');
    }
    return result;
}

export async function scrapeAll<T>(fetcher: (page: number) => Promise<{ items: T[]; hasNext: boolean }>): Promise<T[]> {
    const all: T[] = [];
    let page = 1;
    while (true) {
        const { items, hasNext } = await fetcher(page);
        all.push(...items);
        if (!hasNext) break;
        page++;
    }
    return all;
}
