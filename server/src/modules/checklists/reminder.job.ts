import { prisma } from 'config/database.config';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import logger from 'util/logger.util';
import { register, secondsUntilNextRun } from 'job/manager.job';
import { createCalendar, loadSchedule } from 'util/office.util';
import { toZonedUTCDay, isWithinWorkingHours } from 'util/timezone.util';
import { findPendingTasks } from 'modules/performance/details/details.model';
import { awaitingVerificationWhere, toVerifyWhere } from 'modules/checklists/checklists.model';

const formatCount = (n: number): string => (n > 99 ? '99+' : String(n));

const pendingPhrase = (checklist: number, chainlist: number): string => {
    const total = checklist + chainlist;
    const tasks = `${formatCount(total)} pending task${total > 1 ? 's' : ''}`;
    if (checklist > 0 && chainlist > 0) {
        return `${tasks} (${formatCount(checklist)} in Checklists, ${formatCount(chainlist)} in Chainlists)`;
    }
    return `${tasks} in ${checklist > 0 ? 'Checklists' : 'Chainlists'}`;
};

export interface ReminderCounts {
    checklist: number;
    chainlist: number;
    awaiting: number;
    toVerify: number;
}

const doerSentence = ({ checklist, chainlist, awaiting }: ReminderCounts): string | null => {
    const pending = checklist + chainlist;
    const them = pending > 1 ? 'them' : 'it';
    if (pending > 0 && awaiting > 0) {
        return `Reminder: you have ${pendingPhrase(checklist, chainlist)} and ${formatCount(awaiting)} awaiting verification, don't forget to complete ${them} before time.`;
    }
    if (pending > 0) {
        return `Reminder: you have ${pendingPhrase(checklist, chainlist)}, don't forget to complete ${them} before time.`;
    }
    if (awaiting > 0) {
        return `Reminder: you have ${formatCount(awaiting)} task${awaiting > 1 ? 's' : ''} awaiting verification from your assigner.`;
    }
    return null;
};

export const buildReminderText = (counts: ReminderCounts): string | null => {
    const forDoer = doerSentence(counts);
    if (counts.toVerify === 0) return forDoer;
    const toVerify = `${formatCount(counts.toVerify)} task${counts.toVerify > 1 ? 's' : ''} waiting for your verification.`;
    return forDoer ? `${forDoer} You also have ${toVerify}` : `Reminder: you have ${toVerify}`;
};

export const run = async (): Promise<void> => {
    const today = toZonedUTCDay(new Date());

    const cal = await createCalendar();
    if (cal.isOfficeClosed(today)) {
        logger.info('[ReminderJob] Office is closed today — skipping.');
        return;
    }

    const employees = await prisma.employee.findMany({ where: { deleted_at: null }, select: { id: true } });

    for (const { id } of employees) {
        try {
            const schedule = await loadSchedule(id);
            if (!schedule?.phone || !schedule.start_time || !schedule.working_hours) continue;
            if (!isWithinWorkingHours(schedule.start_time, schedule.working_hours)) continue;
            if (await cal.isOnLeave(id, today)) continue;

            const [{ checklistTasks, chainlistTasks }, awaiting, toVerify] = await Promise.all([
                findPendingTasks(id),
                prisma.checklistTask.count({ where: awaitingVerificationWhere(id) }),
                prisma.checklistTask.count({ where: toVerifyWhere(id) }),
            ]);
            const text = buildReminderText({
                checklist: checklistTasks.length,
                chainlist: chainlistTasks.length,
                awaiting,
                toVerify,
            });
            if (!text) continue;

            await enqueueNotification({
                text,
                phone: toWhatsappNumber(schedule.phone_code, schedule.phone),
                email: schedule.email || undefined,
                expiresInSeconds: secondsUntilNextRun(),
            });
            logger.info(
                `[ReminderJob] Notified ${schedule.name} (${schedule.phone}) — ${checklistTasks.length} checklist and ${chainlistTasks.length} chainlist pending, ${awaiting} awaiting verification, ${toVerify} to verify`,
            );
        } catch (e) {
            logger.error(`[ReminderJob] Failed to notify ${id}: ${(e as Error).message}`);
        }
    }
};

export const start = (): void => {
    register(() => run().catch((e: Error) => logger.error(`[ReminderJob] Run failed: ${e.message}`)));
};
