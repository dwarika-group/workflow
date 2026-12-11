import { toZonedUTCDay, zonedDateParts } from './timezone.util';

import { advanceRepeatDay } from './repeatDay';
import type { Frequency } from './repeatDay';
export type { Frequency } from './repeatDay';

export const FREQUENCY_LABEL: Record<Frequency, string> = {
    DAILY: 'Daily',
    WEEKLY: 'Weekly',
    FORTNIGHTLY: 'Fortnightly',
    MONTHLY: 'Monthly',
    QUARTERLY: 'Quarterly',
    SEMIANNUALLY: 'Semiannually',
    ANNUALLY: 'Annually',
};

export const MAX_REPEAT_START_DAY = 28;

export const REPEAT_START_DAY_MESSAGE = 'Repeating schedules cannot start on the 29th, 30th or 31st.';

export const isAllowedRepeatStart = (startsAt: string | number | Date): boolean =>
    zonedDateParts(startsAt).day <= MAX_REPEAT_START_DAY;

export const getNextDueDay = (
    startsAt: string | number | Date,
    frequency: Frequency,
    lastSpawnedAt: string | number | Date | null,
): Date => {
    const current = toZonedUTCDay(startsAt);
    const startDay = current.getUTCDate();
    if (lastSpawnedAt) {
        const last = toZonedUTCDay(lastSpawnedAt);
        while (current <= last) advanceRepeatDay(current, frequency, startDay);
    }
    return current;
};

export const getDueDates = (
    startsAt: string | number | Date,
    frequency: Frequency,
    lastSpawnedAt: string | number | Date | null,
    { preserveTime = false, through = toZonedUTCDay(new Date()) }: { preserveTime?: boolean; through?: Date } = {},
): Date[] => {
    const startDay = toZonedUTCDay(startsAt).getUTCDate();
    const { hour, minute } = preserveTime ? zonedDateParts(startsAt) : { hour: 0, minute: 0 };

    const dueDates: Date[] = [];
    const current = getNextDueDay(startsAt, frequency, lastSpawnedAt);

    while (current <= through) {
        const due = new Date(current);
        due.setUTCHours(hour, minute, 0, 0);
        dueDates.push(due);
        advanceRepeatDay(current, frequency, startDay);
    }

    return dueDates;
};
