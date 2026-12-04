import { toZonedUTCDay, zonedDateParts } from './timezone.util';

export type Frequency = 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';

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

const MONTH_INTERVALS = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUALLY: 6, ANNUALLY: 12 };

const advanceRepeatDay = (current: Date, frequency: Frequency, startDay: number): void => {
    switch (frequency) {
        case 'DAILY':
            current.setUTCDate(current.getUTCDate() + 1);
            break;
        case 'WEEKLY':
            current.setUTCDate(current.getUTCDate() + 7);
            break;
        case 'FORTNIGHTLY':
            current.setUTCDate(current.getUTCDate() + 14);
            break;
        default:
            current.setUTCMonth(current.getUTCMonth() + MONTH_INTERVALS[frequency] + 1, 0);
            current.setUTCDate(Math.min(startDay, current.getUTCDate()));
            break;
    }
};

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
