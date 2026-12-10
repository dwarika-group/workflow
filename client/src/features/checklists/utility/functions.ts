import dayjs, { getDateDialogRange } from 'utils/dayjs';

export const isPastChecklistTask = (plannedAt: string): boolean =>
    dayjs(plannedAt.slice(0, 10)).isBefore(dayjs(), 'day');

export const canPostponeTask = (plannedAt: string): boolean =>
    dayjs(plannedAt.slice(0, 10)).isBefore(getDateDialogRange().maxDate, 'day');

export function processTime(time: string): string {
    const date = dayjs(time.slice(0, 10));
    if (!date.isValid()) return 'Invalid time';
    const day = date.startOf('day').diff(dayjs().startOf('day'), 'day');
    if (day < 0) return 'Overdue';
    if (day === 0) return 'Due today';
    if (day === 1) return '1 day left';
    return `${day} days left`;
}
