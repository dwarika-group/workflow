import { redis, scanKeys } from 'config/cache.config';
import logger from 'util/logger.util';

export const toWhatsappNumber = (countryCode: string, phone: string): string =>
    `${countryCode.replace(/\D/g, '')}${phone}`;

export interface NotificationItem {
    id: string;
    to: string;
    text: string;
    sent_at: string | null;
    fail_count: number;
}

type Channel = 'phone' | 'email';

const MAX_FAILURES = 5;
const QUEUE_TTL_SECONDS = 24 * 60 * 60;

const DATA_KEY_PREFIX: Record<Channel, string> = {
    phone: 'notifications:phone:data:',
    email: 'notifications:email:data:',
};

const dataKeyPattern = (channel: Channel): string => `${DATA_KEY_PREFIX[channel]}*`;

const enqueueListeners = new Set<() => void>();

export const onEnqueue = (fn: () => void): (() => void) => {
    enqueueListeners.add(fn);
    return () => enqueueListeners.delete(fn);
};

const enqueueOne = async (channel: Channel, to: string, text: string): Promise<void> => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 9);
    const item: NotificationItem = { id, to, text, sent_at: null, fail_count: 0 };

    await redis.set(`${DATA_KEY_PREFIX[channel]}${id}`, JSON.stringify(item), 'EX', QUEUE_TTL_SECONDS);
};

export const enqueueNotification = async (payload: {
    text: string;
    phone?: string;
    email?: string;
}): Promise<boolean> => {
    const tasks: Promise<void>[] = [];
    if (payload.phone) tasks.push(enqueueOne('phone', payload.phone, payload.text));
    if (payload.email) tasks.push(enqueueOne('email', payload.email, payload.text));
    if (tasks.length === 0) return false;

    await Promise.all(tasks);
    enqueueListeners.forEach((fn) => fn());
    return true;
};

export const processPendingNotifications = async (
    channel: Channel,
    sendFn: (item: NotificationItem) => Promise<void>,
): Promise<void> => {
    const keys = await scanKeys(dataKeyPattern(channel));

    for (const key of keys) {
        const raw = await redis.get(key);
        if (!raw) continue;

        const item: NotificationItem = JSON.parse(raw);

        if (item.sent_at || item.fail_count >= MAX_FAILURES) {
            await redis.del(key);
            continue;
        }

        try {
            await sendFn(item);
            await redis.del(key);
        } catch (e) {
            item.fail_count += 1;
            logger.error(
                `[NotificationQueue] ${channel} task failed (attempt ${item.fail_count}/${MAX_FAILURES}): ${(e as Error).message}`,
            );

            if (item.fail_count >= MAX_FAILURES) {
                logger.error(
                    `[NotificationQueue] ${channel} task ${item.id} dropped after ${MAX_FAILURES} failed attempts.`,
                );
                await redis.del(key);
            } else {
                await redis.set(key, JSON.stringify(item), 'KEEPTTL');
            }
        }
    }
};

export const queueLength = async (): Promise<number> => {
    const [phoneKeys, emailKeys] = await Promise.all([
        scanKeys(dataKeyPattern('phone')),
        scanKeys(dataKeyPattern('email')),
    ]);
    return phoneKeys.length + emailKeys.length;
};
