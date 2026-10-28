import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { emitToAll } from 'core/emitter';
import logger from 'util/logger.util';
import { register, interval } from 'job/manager.job';
import { BROADCAST_KEY } from './broadcasts.constants';
import { isRepeatDue } from './broadcasts.schedule';
import { invalidateBroadcastIds, dropBroadcastSearchCache } from './broadcasts.service';

const FAST = 1 * 60 * 1000;

let cancelHourly: (() => void) | null = null;
let fastCancel: (() => void) | null = null;
let isFast = false;

const poll = () => run().catch((error: Error) => logger.error(`[BroadcastJob] Run failed: ${error.message}`));

const DUE_SELECT = {
    id: true,
    message: true,
    cc_family: true,
    executed_at: true,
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

let isRunning = false;

export const run = async (): Promise<void> => {
    if (isRunning) return;
    isRunning = true;
    try {
        await dispatchDue();
    } finally {
        isRunning = false;
    }
};

const dispatchDue = async (): Promise<void> => {
    const now = new Date();

    const [firstTimeDue, repeatingCandidates] = await Promise.all([
        prisma.broadcastMessage.findMany({
            where: {
                OR: [{ scheduled_at: null }, { scheduled_at: { lte: now } }],
                executed_at: null,
            },
            select: DUE_SELECT,
        }),
        prisma.broadcastMessage.findMany({
            where: { frequency: { not: null }, executed_at: { not: null } },
            select: { ...DUE_SELECT, scheduled_at: true, executed_at: true, frequency: true },
        }),
    ]);

    const repeatingDue = repeatingCandidates.filter((b) => isRepeatDue(b.scheduled_at!, b.frequency!, b.executed_at));

    const due = [...firstTimeDue, ...repeatingDue];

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
                where: { id: broadcast.id, executed_at: broadcast.executed_at },
                data: { executed_at: sentAt },
            });
            if (claimed.count === 0) continue;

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
        }
    }

    if (isFast) {
        const remaining = await prisma.broadcastMessage.count({
            where: { scheduled_at: null, executed_at: null },
        });
        if (remaining === 0) {
            logger.info('[BroadcastJob] No pending immediate broadcasts, slowing down.');
            if (fastCancel) {
                fastCancel();
                fastCancel = null;
            }
            isFast = false;
            cancelHourly = register(poll);
        }
    }
};

export const accelerate = (): void => {
    if (!isFast) {
        logger.info('[BroadcastJob] Immediate broadcast queued, switching to 1 min interval.');
        if (cancelHourly) {
            cancelHourly();
            cancelHourly = null;
        }
        isFast = true;
        fastCancel = interval(FAST, poll);
        run().catch((e: Error) => logger.error(`[BroadcastJob] Accelerated run failed: ${e.message}`));
    }
};

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[BroadcastJob] Initial run failed: ${e.message}`));
    cancelHourly = register(poll);
};
