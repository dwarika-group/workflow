import dayjs, { formatShortDate } from 'utils/dayjs';
import { matchesSearch } from 'utils/searchKeywords';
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
        date.format('DD/MM/YYYY'),
        date.format('D/M/YYYY'),
        ...text,
    );
};
