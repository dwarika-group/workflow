import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { notificationSubject } from 'util/notificationSubject.util';
import { cachedNotificationCheck } from 'util/notificationCache.util';
import logger from 'util/logger.util';
import { scheduleByDeadline } from 'job/manager.job';
import { createCalendar, dutyHoursToday, loadHalfDays } from 'util/office.util';
import { toZonedUTCDay, isWithinWorkingHours, zonedDateParts, fromZonedWallClock } from 'util/timezone.util';
import { loadPendingReminderCount, loadReminderEmployees } from './reminder.cache';
import { REMINDER_CALENDAR_REVISION } from './reminder.constants';

const REMINDER_INTERVAL_HOURS = 3;
const HOUR_MS = 60 * 60 * 1000;

export const buildReminderMessage = (count: number): string =>
    `Reminder: you have ${count} pending task${count === 1 ? '' : 's'}, don't forget to complete ${count === 1 ? 'it' : 'them'} before time.`;

export const isReminderHour = (now: Date): boolean => {
    const { hour, minute } = zonedDateParts(now);
    return hour % REMINDER_INTERVAL_HOURS === 0 && minute === 0;
};

export const nextReminderAt = (now: Date): number => {
    const { year, month, day, hour } = zonedDateParts(now);
    const nextHour = (Math.floor(hour / REMINDER_INTERVAL_HOURS) + 1) * REMINDER_INTERVAL_HOURS;
    return fromZonedWallClock(new Date(Date.UTC(year, month - 1, day, nextHour))).getTime();
};

export const run = async (now = new Date()): Promise<void> => {
    if (!isReminderHour(now)) return;
    const deliveryDeadline = Math.floor(now.getTime() / 60_000) * 60_000 + HOUR_MS;
    if (Date.now() >= deliveryDeadline) return;

    const today = toZonedUTCDay(now);
    const employees = await loadReminderEmployees();
    if (employees.length === 0) return;

    const cal = await createCalendar();
    if (cal.isOfficeClosed(today)) {
        logger.info('[ReminderJob] Office is closed today — skipping.');
        return;
    }

    const { officeHalfDay, halfDayLeaveIds } = await cachedNotificationCheck(
        `checklists:reminders:calendar:${today.toISOString()}`,
        [REMINDER_CALENDAR_REVISION],
        async () => {
            const halfDays = await loadHalfDays(today);
            return { officeHalfDay: halfDays.officeHalfDay, halfDayLeaveIds: [...halfDays.halfDayLeaveIds] };
        },
    );
    const halfDays = { officeHalfDay, halfDayLeaveIds: new Set(halfDayLeaveIds) };

    for (const schedule of employees) {
        try {
            const { id } = schedule;
            if (!schedule.phone || !schedule.start_time || !schedule.working_hours) continue;
            const dutyHours = dutyHoursToday(id, schedule.working_hours, halfDays);
            if (!isWithinWorkingHours(schedule.start_time, dutyHours, now)) continue;
            if (await cal.isOnLeave(id, today)) continue;

            const count = await loadPendingReminderCount(id);
            if (count === 0) continue;

            const expiresInSeconds = Math.floor((deliveryDeadline - Date.now()) / 1000);
            if (expiresInSeconds <= 0) return;

            await enqueueNotification({
                text: buildReminderMessage(count),
                subject: notificationSubject('Task Reminder'),
                phone: toWhatsappNumber(schedule.phone_code, schedule.phone),
                email: schedule.email || undefined,
                expiresInSeconds,
            });
            logger.info(`[ReminderJob] Notified ${schedule.name} — ${count} pending tasks`);
        } catch (e) {
            logger.error(`[ReminderJob] Failed to notify ${schedule.id}: ${(e as Error).message}`);
        }
    }
};

export const start = (): void => {
    let nextAt = nextReminderAt(new Date());
    const schedule = scheduleByDeadline(
        async () => {
            if (Date.now() < nextAt) return nextAt;
            await run(new Date(nextAt));
            nextAt = nextReminderAt(new Date());
            return nextAt;
        },
        (error) => logger.error(`[ReminderJob] Run failed: ${(error as Error).message}`),
    );
    schedule();
};
