import { prisma } from 'config/database.config';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { notificationSubject } from 'util/notificationSubject.util';
import logger from 'util/logger.util';
import { taskReminderRecipientWhere } from './reminder.constants';

export async function notifyChecklistTasks(
    tasks: readonly { name: string; doer_id: string }[],
    type: 'Assigned' | 'Revision' = 'Assigned',
): Promise<void> {
    if (!tasks.length) return;
    try {
        const recipients = await prisma.employee.findMany({
            where: { ...taskReminderRecipientWhere, id: { in: [...new Set(tasks.map((task) => task.doer_id))] } },
            select: { id: true, phone_code: true, phone: true, email: true },
        });
        const recipientsById = new Map(recipients.map((recipient) => [recipient.id, recipient]));
        await Promise.all(
            tasks.map(async (task) => {
                const recipient = recipientsById.get(task.doer_id);
                if (!recipient) return;
                await enqueueNotification({
                    text: `${type}: ${task.name}`,
                    subject: notificationSubject(`Task ${type}`),
                    phone: toWhatsappNumber(recipient.phone_code, recipient.phone),
                    email: recipient.email || undefined,
                    expiresInSeconds: 60 * 60,
                    wakeImmediately: true,
                });
            }),
        );
    } catch (error) {
        logger.error(`[Checklists] Failed to queue task notifications: ${(error as Error).message}`);
    }
}
