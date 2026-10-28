import { prisma } from 'config/database.config';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import logger from 'util/logger.util';
import { register } from 'job/manager.job';
import { createCalendar, loadSchedule } from 'util/office.util';
import { toZonedUTCDay, isWithinWorkingHours } from 'util/timezone.util';

const formatCount = (n: number): string => (n > 99 ? '99+' : String(n));

export const run = async (): Promise<void> => {
    const today = toZonedUTCDay(new Date());

    const cal = await createCalendar();
    if (cal.isOfficeClosed(today)) {
        logger.info('[ReminderJob] Office is closed today — skipping.');
        return;
    }

    const [pendingTasks, unverifiedTasks] = await Promise.all([
        prisma.checklistTask.findMany({
            where: { completed_at: null, doer: { deleted_at: null } },
            select: { doer_id: true },
        }),
        prisma.checklistTask.findMany({
            where: { completed_at: { not: null }, verified_at: null, doer: { deleted_at: null } },
            select: { doer_id: true },
        }),
    ]);

    const pendingCounts = new Map<string, number>();
    for (const { doer_id } of pendingTasks) {
        pendingCounts.set(doer_id, (pendingCounts.get(doer_id) ?? 0) + 1);
    }

    const unverifiedCounts = new Map<string, number>();
    for (const { doer_id } of unverifiedTasks) {
        unverifiedCounts.set(doer_id, (unverifiedCounts.get(doer_id) ?? 0) + 1);
    }

    const allDoerIds = new Set([...pendingCounts.keys(), ...unverifiedCounts.keys()]);
    if (allDoerIds.size === 0) return;

    for (const doer_id of allDoerIds) {
        const schedule = await loadSchedule(doer_id);
        if (!schedule?.phone || !schedule.start_time || !schedule.working_hours) continue;
        if (!isWithinWorkingHours(schedule.start_time, schedule.working_hours)) continue;
        if (await cal.isOnLeave(doer_id, today)) continue;

        const pending = pendingCounts.get(doer_id) ?? 0;
        const unverified = unverifiedCounts.get(doer_id) ?? 0;

        let text: string;
        if (pending > 0 && unverified > 0) {
            text = `Reminder: you have ${formatCount(pending)} pending task${pending > 1 ? 's' : ''} and ${formatCount(unverified)} awaiting verification, don't forget to complete ${pending > 1 ? 'them' : 'it'} before time.`;
        } else if (pending > 0) {
            text = `Reminder: you have ${formatCount(pending)} pending task${pending > 1 ? 's' : ''}, don't forget to complete ${pending > 1 ? 'them' : 'it'} before time.`;
        } else {
            text = `Reminder: you have ${formatCount(unverified)} task${unverified > 1 ? 's' : ''} awaiting verification from your assigner.`;
        }

        try {
            await enqueueNotification({
                text,
                phone: toWhatsappNumber(schedule.phone_code, schedule.phone),
                email: schedule.email || undefined,
            });
            logger.info(
                `[ReminderJob] Notified ${schedule.name} (${schedule.phone}) — ${pending} pending, ${unverified} awaiting verification`,
            );
        } catch (e) {
            logger.error(`[ReminderJob] Failed to notify ${schedule.name}: ${(e as Error).message}`);
        }
    }
};

export const start = (): void => {
    register(() => run().catch((e: Error) => logger.error(`[ReminderJob] Run failed: ${e.message}`)));
};
