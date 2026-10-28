import { getDueDates } from 'util/repeating.util';
import type { Frequency } from 'util/repeating.util';
import { toZonedUTCDay, zonedDateParts } from 'util/timezone.util';

export const getZonedClock = (at: Date = new Date()): Date => {
    const { hour, minute } = zonedDateParts(at);
    const clock = toZonedUTCDay(at);
    clock.setUTCHours(hour, minute, 0, 0);
    return clock;
};

export const isRepeatDue = (scheduledAt: Date, frequency: Frequency, executedAt: Date | null): boolean => {
    const clock = getZonedClock();
    return getDueDates(scheduledAt, frequency, executedAt, { preserveTime: true }).some((due) => due <= clock);
};
