import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { emitToAll } from 'core/emitter';
import logger from 'util/logger.util';
import { JOB_RETRY_MS, scheduleByDeadline } from 'job/manager.job';
import { BROADCAST_KEY } from './broadcasts.constants';
import { getNextRepeatAt } from './broadcasts.schedule';
import { invalidateBroadcastIds, dropBroadcastSearchCache } from './broadcasts.service';

const RESCAN_MS = 60 * 60 * 1000;

const DUE_SELECT = {
    id: true,
    message: true,
    cc_family: true,
    executed_at: true,
    scheduled_at: true,
    frequency: true,
    recipients: {
        select: {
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

const dispatchDue = async (): Promise<number> => {
    const now = new Date();
    const [due, nextScheduled, repeating] = await Promise.all([
        prisma.broadcastMessage.findMany({
            where: {
                OR: [{ scheduled_at: null }, { scheduled_at: { lte: now } }],
                executed_at: null,
            },
            select: DUE_SELECT,
        }),
        prisma.broadcastMessage.findFirst({
            where: { executed_at: null, scheduled_at: { gt: now } },
            orderBy: { scheduled_at: 'asc' },
            select: { scheduled_at: true },
        }),
        prisma.broadcastMessage.findMany({
            where: { frequency: { not: null }, executed_at: { not: null }, scheduled_at: { not: null } },
            select: DUE_SELECT,
        }),
    ]);

    let nextAt = nextScheduled?.scheduled_at?.getTime() ?? Infinity;
    for (const broadcast of repeating) {
        const { scheduled_at, frequency, executed_at } = broadcast;
        if (!scheduled_at || !frequency || !executed_at) continue;
        const occurrence = getNextRepeatAt(scheduled_at, frequency, executed_at);
        if (occurrence <= now) due.push(broadcast);
        else nextAt = Math.min(nextAt, occurrence.getTime());
    }

    for (const broadcast of due) {
        try {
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
                nextAt = Math.min(nextAt, Date.now() + JOB_RETRY_MS);
                continue;
            }
            if (broadcast.frequency && broadcast.scheduled_at) {
                const repeatAt = getNextRepeatAt(broadcast.scheduled_at, broadcast.frequency, sentAt);
                nextAt = Math.min(nextAt, repeatAt.getTime());
            }

            const results = await Promise.all(
                recipients.map((r) => enqueueNotification({ text: broadcast.message, phone: r.phone, email: r.email })),
            );
            if (!results.some(Boolean)) {
                logger.warn(`[BroadcastJob] ${broadcast.id} had no reachable recipients.`);
            }

            await Promise.all([
                redis.del(BROADCAST_KEY(broadcast.id)),
                invalidateBroadcastIds(),
                dropBroadcastSearchCache(),
            ]);
            emitToAll('broadcasts:send', { id: broadcast.id, executed_at: sentAt.toISOString() });
        } catch (e) {
            logger.error(`[BroadcastJob] Failed for ${broadcast.id}: ${(e as Error).message}`);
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
