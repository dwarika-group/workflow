import dayjs, { getDateDialogRange } from 'utils/dayjs';

export const canWithdrawTask = (plannedAt: string): boolean => !dayjs(plannedAt).isBefore(dayjs(), 'day');

export const canPostponeTask = (plannedAt: string): boolean =>
    canWithdrawTask(plannedAt) && dayjs(plannedAt).isBefore(getDateDialogRange().maxDate, 'day');

export function processTime(time: string): string {
    const date = dayjs(time);
    if (!date.isValid()) return 'Invalid time';
    const day = date.startOf('day').diff(dayjs().startOf('day'), 'day');
    if (day < 0) return 'Overdue';
    if (day === 0) return 'Due today';
    if (day === 1) return '1 day left';
    return `${day} days left`;
}
