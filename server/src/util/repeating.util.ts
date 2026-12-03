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

const advanceRepeatDay = (current: Date, frequency: Frequency): void => {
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
        case 'MONTHLY':
            current.setUTCMonth(current.getUTCMonth() + 1);
            break;
        case 'QUARTERLY':
            current.setUTCMonth(current.getUTCMonth() + 3);
            break;
        case 'SEMIANNUALLY':
            current.setUTCMonth(current.getUTCMonth() + 6);
            break;
        case 'ANNUALLY':
            current.setUTCFullYear(current.getUTCFullYear() + 1);
            break;
    }
};

export const getNextDueDay = (
    startsAt: string | number | Date,
    frequency: Frequency,
    lastSpawnedAt: string | number | Date | null,
): Date => {
    const current = toZonedUTCDay(startsAt);
    if (lastSpawnedAt) {
        const last = toZonedUTCDay(lastSpawnedAt);
        while (current <= last) advanceRepeatDay(current, frequency);
    }
    return current;
};

export const getDueDates = (
    startsAt: string | number | Date,
    frequency: Frequency,
    lastSpawnedAt: string | number | Date | null,
    { preserveTime = false }: { preserveTime?: boolean } = {},
): Date[] => {
    const today = toZonedUTCDay(new Date());
    const { hour, minute } = preserveTime ? zonedDateParts(startsAt) : { hour: 0, minute: 0 };

    const dueDates: Date[] = [];
    const current = getNextDueDay(startsAt, frequency, lastSpawnedAt);

    while (current <= today) {
        const due = new Date(current);
        due.setUTCHours(hour, minute, 0, 0);
        dueDates.push(due);
        advanceRepeatDay(current, frequency);
    }

    return dueDates;
};
