import type { Calendar } from 'util/office.util';
import { getDueDates, getNextDueDay } from 'util/repeating.util';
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

export const planRepeatingOccurrences = async (
    calendar: Calendar,
    rule: Pick<RecurringRow, 'starts_at' | 'frequency'> & { doer_id: string },
    today: Date,
    executedAt: Date | null = null,
): Promise<{ dates: Date[]; resumeFrom: Date | undefined; hasDueDates: boolean }> => {
    const dueDates = getDueDates(fromZonedWallClock(rule.starts_at), rule.frequency, executedAt, { through: today });
    const planned = new Map<number, Date>();
    let resumeFrom: Date | undefined;

    for (const dueDay of dueDates) {
        const day = await getRepeatingPlannedDay(calendar, rule, dueDay);
        if (!day) continue;
        if (day > today) {
            if (!resumeFrom) {
                // The job scans dates after its checkpoint. Leave the first deferred due day for the job.
                resumeFrom = new Date(dueDay);
                resumeFrom.setUTCDate(resumeFrom.getUTCDate() - 1);
                resumeFrom = fromZonedWallClock(resumeFrom);
            }
        } else {
            planned.set(day.getTime(), day);
        }
    }

    return { dates: [...planned.values()], resumeFrom, hasDueDates: dueDates.length > 0 };
};
