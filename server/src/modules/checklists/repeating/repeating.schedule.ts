import type { Calendar } from 'util/office.util';
import { getNextDueDay } from 'util/repeating.util';
import { fromZonedWallClock, toZonedUTCDay } from 'util/timezone.util';
import type { RecurringRow } from './repeating.model';

export const getRepeatingPlannedDay = async (
    calendar: Calendar,
    rule: Pick<RecurringRow, 'starts_at' | 'frequency'> & { doer_id: string },
    dueDay: Date,
): Promise<Date | null> => {
    const noon = new Date(dueDay);
    noon.setUTCHours(12);
    const available = await calendar.nextAvailable(fromZonedWallClock(noon), rule.doer_id);
    if (!available) return null;

    const day = toZonedUTCDay(available);
    if (day.getTime() === dueDay.getTime()) return day;

    const previousDay = new Date(day);
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const scheduled = getNextDueDay(
        fromZonedWallClock(rule.starts_at),
        rule.frequency,
        fromZonedWallClock(previousDay),
    );
    return scheduled.getTime() === day.getTime() ? null : day;
};
