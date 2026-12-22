import logger from 'util/logger.util';
import { processPendingNotifications, NotificationItem, queueLength, onEnqueue } from 'util/notification.util';
import type { NotificationChannel } from 'util/notification.util';
import { register, interval } from './manager.job';
import nodemailer from 'nodemailer';
import {
    APP_NAME,
    GMAIL_APP_KEY,
    GMAIL_EMAIL_ID,
    MAYTAPI_API_KEY,
    MAYTAPI_PHONE_ID,
    MAYTAPI_PRODUCT_ID,
} from 'config/env.config';

const FAST = 5 * 1000;
const SEND_TIMEOUT_MS = 15 * 1000;

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: GMAIL_EMAIL_ID,
        pass: GMAIL_APP_KEY,
    },
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: SEND_TIMEOUT_MS,
});

export const sendGmailMessage = async (item: NotificationItem): Promise<void> => {
    if (!GMAIL_EMAIL_ID) throw new Error('GMAIL_EMAIL_ID is required to send email.');

    try {
        await transporter.sendMail({
            from: { name: APP_NAME, address: GMAIL_EMAIL_ID },
            to: item.to,
            subject: item.subject ?? APP_NAME,
            text: item.text,
        });
    } catch (error) {
        throw new Error(`Gmail responded ${(error as Error).message}`);
    }
};

const maytapiUrl = `https://api.maytapi.com/api/${MAYTAPI_PRODUCT_ID}/${MAYTAPI_PHONE_ID}/sendMessage`;

const readMaytapiResult = (body: string): { success?: boolean; message?: string } | null => {
    try {
        return JSON.parse(body) as { success?: boolean; message?: string };
    } catch {
        return null;
    }
};

export const sendMaytapiMessage = async (item: NotificationItem): Promise<void> => {
    const res = await fetch(maytapiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-maytapi-key': MAYTAPI_API_KEY,
        },
        body: JSON.stringify({
            to_number: item.to,
            type: 'text',
            message: item.text,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });

    const body = await res.text();
    if (!res.ok) throw new Error(`Maytapi responded ${res.status}: ${body}`);
    const result = readMaytapiResult(body);
    if (result?.success === false) throw new Error(`Maytapi refused the message: ${result.message ?? body}`);
};

const SENDERS: Record<NotificationChannel, (item: NotificationItem) => Promise<void>> = {
    email: sendGmailMessage,
    phone: sendMaytapiMessage,
};

let cancelHourly: (() => void) | null = null;
let fastCancel: (() => void) | null = null;
let isFast = false;
let enqueueRevision = 0;
const running: Record<NotificationChannel, boolean> = { phone: false, email: false };

const poll = () => run().catch((e: Error) => logger.error(`[NotificationJob] Run failed: ${e.message}`));

const runChannel = async (channel: NotificationChannel): Promise<void> => {
    if (running[channel]) return;
    running[channel] = true;
    try {
        await processPendingNotifications(channel, SENDERS[channel]);
    } catch (e) {
        logger.error(`[NotificationJob] Polling error (${channel}): ${(e as Error).message}`);
    } finally {
        running[channel] = false;
    }
};

const run = async (): Promise<void> => {
    await Promise.all([runChannel('email'), runChannel('phone')]);

    if (isFast && !running.email && !running.phone) {
        const revision = enqueueRevision;
        const remaining = await queueLength();
        if (remaining === 0 && revision === enqueueRevision) {
            logger.info('[NotificationJob] Queue drained, slowing down.');
            if (fastCancel) {
                fastCancel();
                fastCancel = null;
            }
            isFast = false;
            cancelHourly = register(poll);
        }
    }
};

const handleEnqueue = (wakeImmediately: boolean): void => {
    enqueueRevision++;
    if (!isFast) {
        logger.info('[NotificationJob] Notification queued, switching to fast interval.');
        if (cancelHourly) {
            cancelHourly();
            cancelHourly = null;
        }
        isFast = true;
        fastCancel = interval(FAST, poll);
    }
    if (wakeImmediately) void poll();
};

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[NotificationJob] Initial run failed: ${e.message}`));
    cancelHourly = register(poll);
    onEnqueue(handleEnqueue);
};
