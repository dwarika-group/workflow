import { prisma } from 'config/database.config';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import logger from 'util/logger.util';
import { register, secondsUntilNextRun } from 'job/manager.job';
import { createCalendar, dutyHoursToday, loadHalfDays, loadSchedule } from 'util/office.util';
import { toZonedUTCDay, isWithinWorkingHours, getZonedMinutesSinceMidnight } from 'util/timezone.util';
import { findPendingTasks } from 'modules/performance/details/details.model';
import { awaitingVerificationWhere, toVerifyWhere } from 'modules/checklists/checklists.model';

const formatCount = (n: number): string => (n > 99 ? '99+' : String(n));
const tasks = (n: number): string => `${formatCount(n)} task${n > 1 ? 's' : ''}`;
const pendingTasks = (n: number): string => `${formatCount(n)} pending task${n > 1 ? 's' : ''}`;
const completeThem = (n: number): string => `don't forget to complete ${n > 1 ? 'them' : 'it'} before time.`;

export interface ReminderCounts {
    checklist: number;
    chainlist: number;
    awaiting: number;
    toVerify: number;
}

const checklistsMessage = ({ checklist, awaiting, toVerify }: ReminderCounts): string | null => {
    let forDoer: string | null = null;
    if (checklist > 0 && awaiting > 0) {
        forDoer = `Reminder: you have ${pendingTasks(checklist)} in Checklists and ${formatCount(awaiting)} awaiting verification, ${completeThem(checklist)}`;
    } else if (checklist > 0) {
        forDoer = `Reminder: you have ${pendingTasks(checklist)} in Checklists, ${completeThem(checklist)}`;
    } else if (awaiting > 0) {
        forDoer = `Reminder: you have ${tasks(awaiting)} in Checklists awaiting verification from your assigner.`;
    }
    if (toVerify === 0) return forDoer;
    return forDoer
        ? `${forDoer} You also have ${tasks(toVerify)} waiting for your verification.`
        : `Reminder: you have ${tasks(toVerify)} in Checklists waiting for your verification.`;
};

const chainlistsMessage = ({ chainlist }: ReminderCounts): string | null =>
    chainlist > 0 ? `Reminder: you have ${pendingTasks(chainlist)} in Chainlists, ${completeThem(chainlist)}` : null;

export const buildReminderMessages = (counts: ReminderCounts): string[] =>
    [checklistsMessage(counts), chainlistsMessage(counts)].filter((text): text is string => text !== null);

const DEFAULT_REMINDER_INTERVAL_HOURS = 3;

const isThreeHourReminderSlot = (startTime: string, now: Date): boolean => {
    const [hour, minute] = startTime.split(':').map(Number) as [number, number];
    const minutesIntoShift = getZonedMinutesSinceMidnight(now) - (hour * 60 + minute);
    return minutesIntoShift >= 0 && Math.floor(minutesIntoShift / 60) % DEFAULT_REMINDER_INTERVAL_HOURS === 0;
};

export interface ReminderDeadlines {
    checklist: Date[];
    chainlist: Date[];
    awaiting: Date[];
    toVerify: Date[];
}

export const isReminderHour = (deadlines: ReminderDeadlines, startTime: string, now: Date): boolean => {
    if (isThreeHourReminderSlot(startTime, now)) return true;

    const today = toZonedUTCDay(now).getTime();
    // Checklist and verification deadlines are stored as calendar dates. Chainlist deadlines are timestamps.
    const isDueDate = (date: Date) => date.getTime() <= today;
    return (
        deadlines.checklist.some(isDueDate) ||
        deadlines.chainlist.some((moment) => isDueDate(toZonedUTCDay(moment))) ||
        deadlines.awaiting.some(isDueDate) ||
        deadlines.toVerify.some(isDueDate)
    );
};

export const run = async (): Promise<void> => {
    const now = new Date();
    const today = toZonedUTCDay(now);

    const cal = await createCalendar();
    if (cal.isOfficeClosed(today)) {
        logger.info('[ReminderJob] Office is closed today — skipping.');
        return;
    }

    const halfDays = await loadHalfDays(today);
    const employees = await prisma.employee.findMany({
        where: {
            deleted_at: null,
            settings: { none: { name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: false } },
        },
        select: { id: true },
    });

    for (const { id } of employees) {
        try {
            const schedule = await loadSchedule(id);
            if (!schedule?.phone || !schedule.start_time || !schedule.working_hours) continue;
            const dutyHours = dutyHoursToday(id, schedule.working_hours, halfDays);
            if (!isWithinWorkingHours(schedule.start_time, dutyHours, now)) continue;
            if (await cal.isOnLeave(id, today)) continue;

            const [{ checklistTasks, chainlistTasks }, awaitingRows, toVerifyRows] = await Promise.all([
                findPendingTasks(id),
                prisma.checklistTask.findMany({ where: awaitingVerificationWhere(id), select: { planned_at: true } }),
                prisma.checklistTask.findMany({ where: toVerifyWhere(id), select: { planned_at: true } }),
            ]);
            const deadlines = {
                checklist: checklistTasks.map((t) => t.planned_at),
                chainlist: chainlistTasks.flatMap((t) => (t.planned_at ? [t.planned_at] : [])),
                awaiting: awaitingRows.map((r) => r.planned_at),
                toVerify: toVerifyRows.map((r) => r.planned_at),
            };
            if (!isReminderHour(deadlines, schedule.start_time, now)) continue;

            const counts = {
                checklist: deadlines.checklist.length,
                chainlist: deadlines.chainlist.length,
                awaiting: deadlines.awaiting.length,
                toVerify: deadlines.toVerify.length,
            };
            const messages = buildReminderMessages(counts);
            if (messages.length === 0) continue;

            for (const text of messages) {
                await enqueueNotification({
                    text,
                    phone: toWhatsappNumber(schedule.phone_code, schedule.phone),
                    email: schedule.email || undefined,
                    expiresInSeconds: secondsUntilNextRun(),
                });
            }
            logger.info(
                `[ReminderJob] Notified ${schedule.name} (${schedule.phone}) — ${counts.checklist} checklist and ${counts.chainlist} chainlist pending, ${counts.awaiting} awaiting verification, ${counts.toVerify} to verify`,
            );
        } catch (e) {
            logger.error(`[ReminderJob] Failed to notify ${id}: ${(e as Error).message}`);
        }
    }
};

export const start = (): void => {
    register(() => run().catch((e: Error) => logger.error(`[ReminderJob] Run failed: ${e.message}`)));
};
