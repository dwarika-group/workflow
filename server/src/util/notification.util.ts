import { redis, scanKeys } from 'config/cache.config';
import logger from 'util/logger.util';

export const toWhatsappNumber = (countryCode: string, phone: string): string =>
    `${countryCode.replace(/\D/g, '')}${phone}`;

export interface NotificationItem {
    id: string;
    to: string;
    text: string;
    subject?: string;
    fail_count: number;
    sent_at: string | null;
    expired_at?: string;
    created_at?: string;
    updated_at?: string;
    queued_at?: number;
}

export type NotificationChannel = 'phone' | 'email';

export interface NotificationPayload {
    text: string;
    subject?: string;
    phone?: string;
    email?: string;
    expiresInSeconds?: number;
    urgent?: boolean;
    wakeImmediately?: boolean;
}

type SendFn = (item: NotificationItem) => Promise<void>;

const MAX_FAILURES = 5;
const QUEUE_TTL_SECONDS = 24 * 60 * 60;

const KEY_PREFIX: Record<NotificationChannel, { urgent: string; regular: string }> = {
    phone: { urgent: 'v1:notifications:phone:urgent:', regular: 'v1:notifications:phone:regular:' },
    email: { urgent: 'v1:notifications:email:urgent:', regular: 'v1:notifications:email:regular:' },
};

const urgentWaiting: Record<NotificationChannel, boolean> = { phone: false, email: false };

const enqueueListeners = new Set<(wakeImmediately: boolean) => void>();

export const onEnqueue = (fn: (wakeImmediately: boolean) => void): (() => void) => {
    enqueueListeners.add(fn);
    return () => enqueueListeners.delete(fn);
};

const enqueueOne = async (
    channel: NotificationChannel,
    to: string,
    text: string,
    expiresAt: number,
    urgent: boolean,
    subject?: string,
): Promise<void> => {
    const queuedAt = Date.now();
    const id = queuedAt.toString() + Math.random().toString(36).substring(2, 9);
    const timestamp = new Date(queuedAt).toISOString();
    const item: NotificationItem = {
        id,
        to,
        text,
        subject,
        fail_count: 0,
        sent_at: null,
        expired_at: new Date(expiresAt).toISOString(),
        created_at: timestamp,
        updated_at: timestamp,
    };
    const prefix = urgent ? KEY_PREFIX[channel].urgent : KEY_PREFIX[channel].regular;

    await redis.set(`${prefix}${id}`, JSON.stringify(item), 'PXAT', expiresAt);
    if (urgent) urgentWaiting[channel] = true;
};

export const enqueueNotification = async ({
    text,
    subject,
    phone,
    email,
    expiresInSeconds = QUEUE_TTL_SECONDS,
    urgent = false,
    wakeImmediately = false,
}: NotificationPayload): Promise<boolean> => {
    const ttl = Math.max(1, Math.min(Math.floor(expiresInSeconds), QUEUE_TTL_SECONDS));
    const expiresAt = Date.now() + ttl * 1000;
    const tasks: Promise<void>[] = [];
    if (phone) tasks.push(enqueueOne('phone', phone, text, expiresAt, urgent));
    if (email) tasks.push(enqueueOne('email', email, text, expiresAt, urgent, subject));
    if (tasks.length === 0) return false;

    await Promise.all(tasks);
    enqueueListeners.forEach((fn) => fn(urgent || wakeImmediately));
    return true;
};

const queuedKeys = async (prefix: string): Promise<string[]> => (await scanKeys(`${prefix}*`)).sort();

const deliver = async (channel: NotificationChannel, key: string, sendFn: SendFn): Promise<void> => {
    const raw = await redis.get(key);
    if (!raw) return;

    const item: NotificationItem = JSON.parse(raw);

    const expired = item.expired_at !== undefined && Date.parse(item.expired_at) <= Date.now();
    if (expired || item.sent_at || item.fail_count >= MAX_FAILURES) {
        await redis.del(key);
        return;
    }

    try {
        await sendFn(item);
        await redis.del(key);
        const queuedAt = item.created_at ? Date.parse(item.created_at) : item.queued_at;
        if (queuedAt) {
            logger.info(
                `[NotificationQueue] ${channel} message sent ${Math.round((Date.now() - queuedAt) / 1000)} s after it was queued.`,
            );
        }
    } catch (e) {
        item.fail_count += 1;
        item.updated_at = new Date().toISOString();
        logger.error(
            `[NotificationQueue] ${channel} task failed (attempt ${item.fail_count}/${MAX_FAILURES}): ${(e as Error).message}`,
        );

        if (item.fail_count >= MAX_FAILURES) {
            logger.error(
                `[NotificationQueue] ${channel} task ${item.id} dropped after ${MAX_FAILURES} failed attempts.`,
            );
            await redis.del(key);
        } else {
            await redis.set(key, JSON.stringify(item), 'KEEPTTL', 'XX');
        }
    }
};

const deliverUrgent = async (channel: NotificationChannel, sendFn: SendFn, force = false): Promise<void> => {
    if (!force && !urgentWaiting[channel]) return;
    urgentWaiting[channel] = false;
    for (const key of await queuedKeys(KEY_PREFIX[channel].urgent)) await deliver(channel, key, sendFn);
    if (urgentWaiting[channel]) await deliverUrgent(channel, sendFn);
};

export const processPendingNotifications = async (channel: NotificationChannel, sendFn: SendFn): Promise<void> => {
    await deliverUrgent(channel, sendFn, true);

    for (const key of await queuedKeys(KEY_PREFIX[channel].regular)) {
        await deliver(channel, key, sendFn);
        await deliverUrgent(channel, sendFn);
    }
};

export const queueLength = async (): Promise<number> => {
    const counts = await Promise.all(
        (Object.keys(KEY_PREFIX) as NotificationChannel[]).flatMap((channel) =>
            [KEY_PREFIX[channel].urgent, KEY_PREFIX[channel].regular].map((prefix) =>
                scanKeys(`${prefix}*`).then((keys) => keys.length),
            ),
        ),
    );
    return counts.reduce((sum, count) => sum + count, 0);
};
