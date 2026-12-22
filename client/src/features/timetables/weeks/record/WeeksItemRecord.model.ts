import type { WeekDay, WeekSchedule } from 'features/timetables/shared/utility/types';
import { WEEK_DAY_LABELS } from 'features/timetables/shared/utility/weekDayLabels';
import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { matchesSearch, searchKeywords } from 'utils/searchKeywords';

const days: WeekDay[] = [0, 1, 2, 3, 4, 5, 6];
const DAYS = days.map((key) => ({ key, label: WEEK_DAY_LABELS[key], dayLabel: `Day ${key + 1}` }));

export function getVisibleWeekDays(schedule: WeekSchedule, query: string) {
    if (!query.trim()) return DAYS;
    const keywords = searchKeywords(query);
    return DAYS.filter(({ key, label, dayLabel }) =>
        matchesSearch(keywords, label, dayLabel, STATUS_LABEL[schedule[key]]),
    );
}

export function orderVisibleWeekDays(schedule: WeekSchedule, query: string, descending?: boolean) {
    const visible = getVisibleWeekDays(schedule, query);
    return descending ? [...visible].reverse() : visible;
}
