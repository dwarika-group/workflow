import logger from 'util/logger.util';
import { processPendingNotifications, NotificationItem, queueLength, onEnqueue } from 'util/notification.util';
import { register, interval } from './manager.job';
import nodemailer from 'nodemailer';

const FAST = 5 * 1000;

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.GMAIL_EMAIL_ID,
        pass: process.env.GMAIL_APP_KEY,
    },
});

const sendGmailMessage = async (item: NotificationItem): Promise<void> => {
    try {
        await transporter.sendMail({
            from: process.env.APP_NAME,
            to: item.to,
            subject: process.env.APP_NAME,
            text: item.text,
        });
    } catch (error) {
        throw new Error(`Gmail responded ${(error as Error).message}`);
    }
};

const maytapiUrl =
    `https://api.maytapi.com/api/${process.env.MAYTAPI_PRODUCT_ID}` + `/${process.env.MAYTAPI_PHONE_ID}/sendMessage`;

const sendMaytapiMessage = async (item: NotificationItem): Promise<void> => {
    const res = await fetch(maytapiUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-maytapi-key': process.env.MAYTAPI_API_KEY as string,
        },
        body: JSON.stringify({
            to_number: item.to,
            type: 'text',
            message: item.text,
        }),
    });

    if (!res.ok) {
        const body = await res.text();
        throw new Error(`Maytapi responded ${res.status}: ${body}`);
    }
};

let cancelHourly: (() => void) | null = null;
let fastCancel: (() => void) | null = null;
let isFast = false;
let isRunning = false;

const poll = () => run().catch((e: Error) => logger.error(`[NotificationJob] Run failed: ${e.message}`));

const run = async (): Promise<void> => {
    if (isRunning) return;
    isRunning = true;

    try {
        await Promise.all([
            processPendingNotifications('email', sendGmailMessage),
            processPendingNotifications('phone', sendMaytapiMessage),
        ]);
    } catch (e) {
        logger.error(`[NotificationJob] Polling error: ${(e as Error).message}`);
    } finally {
        isRunning = false;
    }

    if (isFast) {
        const remaining = await queueLength();
        if (remaining === 0) {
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

export const accelerate = (): void => {
    if (!isFast) {
        logger.info('[NotificationJob] Notification queued, switching to fast interval.');
        if (cancelHourly) {
            cancelHourly();
            cancelHourly = null;
        }
        isFast = true;
        fastCancel = interval(FAST, poll);
        run().catch((e: Error) => logger.error(`[NotificationJob] Accelerated run failed: ${e.message}`));
    }
};

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[NotificationJob] Initial run failed: ${e.message}`));
    cancelHourly = register(poll);
    onEnqueue(accelerate);
};
