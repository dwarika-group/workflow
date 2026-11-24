import { getNextDueDay } from 'util/repeating.util';
import type { Frequency } from 'util/repeating.util';
import { fromZonedWallClock, zonedDateParts } from 'util/timezone.util';

export const getNextRepeatAt = (scheduledAt: Date, frequency: Frequency, executedAt: Date): Date => {
    const day = getNextDueDay(scheduledAt, frequency, executedAt);
    const { hour, minute, second } = zonedDateParts(scheduledAt);
    day.setUTCHours(hour, minute, second);
    return fromZonedWallClock(day);
};
