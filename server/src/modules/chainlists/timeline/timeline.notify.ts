import { prisma } from 'config/database.config';
import { taskReminderRecipientWhere } from 'modules/checklists/reminder.constants';
import { notificationSubject } from 'util/notificationSubject.util';
import logger from 'util/logger.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { createCalendar, dutyHoursToday, loadHalfDays, loadSchedule } from 'util/office.util';
import { toZonedUTCDay, isWithinWorkingHours } from 'util/timezone.util';

interface NotifyMessageInput {
    blueprintName: string;
    projectName: string;
    stepName: string;
    serialNumber: number;
}

const NOTIFY_EXPIRY_SECONDS = 60 * 60;

const buildNotifyMessage = ({ blueprintName, projectName, stepName, serialNumber }: NotifyMessageInput): string =>
    `Assigned: ${blueprintName} of ${projectName}: ${stepName}: #${serialNumber}.`;

interface NotifyDoersInput extends NotifyMessageInput {
    doerIds: string[];
}

export const notifyDoers = async ({
    doerIds,
    blueprintName,
    projectName,
    stepName,
    serialNumber,
}: NotifyDoersInput): Promise<void> => {
    if (!doerIds || doerIds.length === 0) return;

    const today = toZonedUTCDay(new Date());
    const cal = await createCalendar();
    if (cal.isOfficeClosed(today)) return;

    const doers = await prisma.employee.findMany({
        where: { ...taskReminderRecipientWhere, id: { in: doerIds } },
        select: { id: true },
    });
    if (doers.length === 0) return;

    const text = buildNotifyMessage({ blueprintName, projectName, stepName, serialNumber });
    const halfDays = await loadHalfDays(today);

    await Promise.all(
        doers.map(async ({ id: doerId }) => {
            try {
                const schedule = await loadSchedule(doerId);
                if (!schedule?.phone || !schedule.start_time || !schedule.working_hours) return;
                const dutyHours = dutyHoursToday(doerId, schedule.working_hours, halfDays);
                if (!isWithinWorkingHours(schedule.start_time, dutyHours)) return;
                if (await cal.isOnLeave(doerId, today)) return;

                await enqueueNotification({
                    text,
                    subject: notificationSubject('Task Assigned'),
                    phone: toWhatsappNumber(schedule.phone_code, schedule.phone),
                    email: schedule.email || undefined,
                    expiresInSeconds: NOTIFY_EXPIRY_SECONDS,
                    wakeImmediately: true,
                });
            } catch (e) {
                logger.error(`[ChainlistJob] Failed to notify ${doerId}: ${(e as Error).message}`);
            }
        }),
    );
};
