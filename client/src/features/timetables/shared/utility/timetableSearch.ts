import type { LeaveItem } from './types';
import dayjs, { formatShortDate } from 'utils/dayjs';
import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { STATUS_LABEL } from './statusOptions';

export const UNKNOWN_TIMETABLE_EMPLOYEE = 'Unknown employee';

export const matchesTimetableDate = (
    keywords: readonly string[],
    item: { date: string; status: keyof typeof STATUS_LABEL },
    ...text: Array<string | null | undefined>
): boolean => {
    const date = dayjs(item.date);
    return matchesSearch(
        keywords,
        STATUS_LABEL[item.status],
        item.date,
        formatShortDate(item.date),
        date.format('dddd MMMM D YYYY'),
        date.format('MMMM YYYY'),
        date.format('M'),
        date.format('MM'),
        date.format('YYYY'),
        date.format('DD/MM/YYYY'),
        date.format('D/M/YYYY'),
        ...text,
    );
};

export function filterTimetableLeaves(
    leaves: LeaveItem[],
    query: string,
    year: number,
    order: 'NEWEST' | 'OLDEST',
    findEmployee: (id: string) => { name: string; designation?: string; department?: string } | undefined,
): LeaveItem[] {
    const keywords = searchKeywords(query);
    return leaves
        .filter((leave) => !year || leave.date.startsWith(`${year}-`))
        .filter((leave) => {
            if (!keywords.length) return true;
            const employee = findEmployee(leave.employee_id);
            return matchesTimetableDate(
                keywords,
                leave,
                leave.note,
                leave.employee_id,
                employee?.name,
                employee?.designation,
                employee?.department,
            );
        })
        .sort((a, b) => (order === 'OLDEST' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
}
