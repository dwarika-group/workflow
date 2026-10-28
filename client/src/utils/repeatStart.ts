import type { Dayjs } from 'dayjs';

export const MAX_REPEAT_START_DAY = 28;

export const isRepeatStartDisabled = (date: Dayjs): boolean => date.date() > MAX_REPEAT_START_DAY;

export const repeatStartOrNull = (date: Dayjs | null): Dayjs | null =>
    date && !isRepeatStartDisabled(date) ? date : null;
