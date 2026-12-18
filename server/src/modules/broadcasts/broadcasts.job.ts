import { prisma } from 'config/database.config';
import { readCached } from 'util/cacheBuild.util';
import { notificationSubject } from 'util/notificationSubject.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { emitBroadcastEvent } from './broadcasts.socket';
import logger from 'util/logger.util';
import { JOB_RETRY_MS, scheduleByDeadline } from 'job/manager.job';
import { BROADCASTS_SCHEDULE_KEY, LIST_SELECT } from './broadcasts.constants';
import { getNextRepeatAt } from './broadcasts.schedule';
import { markBroadcastChanged } from './broadcasts.service';
import { invalidateBroadcastSchedule } from './broadcasts.cache';
import { shapeBroadcast } from './broadcasts.view';

const RESCAN_MS = 60 * 60 * 1000;
const SCHEDULE_TTL = 24 * 60 * 60;

const DUE_SELECT = {
    ...LIST_SELECT,
    serial_number: true,
    recipients: {
        select: {
            employee_id: true,
            employee: {
                select: {
                    phone_code: true,
                    phone: true,
                    email: true,
                    deleted_at: true,
                    members: { select: { phone_code: true, phone: true } },
                },
            },
        },
    },
};

const loadBroadcastSchedule = () =>
    readCached(
        BROADCASTS_SCHEDULE_KEY,
        async () => {
            const rows = await prisma.broadcastMessage.findMany({
                where: {
                    OR: [{ executed_at: null }, { frequency: { not: null }, scheduled_at: { not: null } }],
                },
                select: { id: true, scheduled_at: true, executed_at: true, frequency: true },
            });
            return rows.map((row) => ({
                ...row,
                scheduled_at: row.scheduled_at?.toISOString() ?? null,
                executed_at: row.executed_at?.toISOString() ?? null,
            }));
        },
        SCHEDULE_TTL,
    );

const dispatchDue = async (): Promise<number> => {
    const now = new Date();
    const schedule = await loadBroadcastSchedule();
    let nextAt = Infinity;

    for (const entry of schedule) {
        const planned = entry.scheduled_at ? new Date(entry.scheduled_at) : null;
        const executed = entry.executed_at ? new Date(entry.executed_at) : null;
        const occurrence =
            executed && planned && entry.frequency ? getNextRepeatAt(planned, entry.frequency, executed) : planned;

        if (occurrence && occurrence > now) {
            nextAt = Math.min(nextAt, occurrence.getTime());
            continue;
        }

        try {
            const broadcast = await prisma.broadcastMessage.findFirst({
                where: { id: entry.id, executed_at: executed, scheduled_at: planned, frequency: entry.frequency },
                select: DUE_SELECT,
            });
            if (!broadcast) {
                await invalidateBroadcastSchedule();
                nextAt = Math.min(nextAt, Date.now() + JOB_RETRY_MS);
                continue;
            }

            const employees =
                broadcast.recipients.length === 0
                    ? await prisma.employee.findMany({
                          where: { deleted_at: null },
                          select: {
                              phone_code: true,
                              phone: true,
                              email: true,
                              deleted_at: true,
                              members: { select: { phone_code: true, phone: true } },
                          },
                      })
                    : broadcast.recipients.map((r) => r.employee);

            const recipientMap = new Map<string, { code: string; email?: string }>();

            for (const employee of employees) {
                if (employee.deleted_at) continue;
                const empCode = employee.phone_code;
                recipientMap.set(toWhatsappNumber(empCode, employee.phone), {
                    code: empCode,
                    email: employee.email || undefined,
                });
                if (broadcast.cc_family) {
                    for (const member of employee.members) {
                        if (!member.phone) continue;
                        const code = member.phone_code ?? empCode;
                        recipientMap.set(toWhatsappNumber(code, member.phone), { code });
                    }
                }
            }

            const recipients = Array.from(recipientMap.entries()).map(([phone, { email }]) => ({ phone, email }));

            const sentAt = new Date();
            const claimed = await prisma.broadcastMessage.updateMany({
                where: { id: broadcast.id, executed_at: broadcast.executed_at, frequency: broadcast.frequency },
                data: { executed_at: sentAt },
            });
            if (claimed.count === 0) {
                await invalidateBroadcastSchedule();
                nextAt = Math.min(nextAt, Date.now() + JOB_RETRY_MS);
                continue;
            }
            await markBroadcastChanged(broadcast.id);
            await emitBroadcastEvent('broadcasts:send', {
                broadcast: shapeBroadcast({ ...broadcast, executed_at: sentAt }),
            });
            if (broadcast.frequency && broadcast.scheduled_at) {
                const repeatAt = getNextRepeatAt(broadcast.scheduled_at, broadcast.frequency, sentAt);
                nextAt = Math.min(nextAt, repeatAt.getTime());
            }

            const results = await Promise.all(
                recipients.map((r) =>
                    enqueueNotification({
                        text: broadcast.message,
                        subject: notificationSubject(`Broadcast #${broadcast.serial_number}`),
                        phone: r.phone,
                        email: r.email,
                    }),
                ),
            );
            if (!results.some(Boolean)) {
                logger.warn(`[BroadcastJob] ${broadcast.id} had no reachable recipients.`);
            }
        } catch (e) {
            logger.error(`[BroadcastJob] Failed for ${entry.id}: ${(e as Error).message}`);
            nextAt = Math.min(nextAt, Date.now() + JOB_RETRY_MS);
        }
    }

    return nextAt;
};

export const wake = scheduleByDeadline(
    dispatchDue,
    (error) => logger.error(`[BroadcastJob] Run failed: ${(error as Error).message}`),
    RESCAN_MS,
);
export const start = wake;
