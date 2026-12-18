import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { redis, scanKeys } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { enqueueNotification, onEnqueue, processPendingNotifications } from 'util/notification.util';
import type { NotificationItem } from 'util/notification.util';
import { issueOtp } from 'modules/authenticate/otp/otp.service';
import { createScope, createEmployee } from '../fixtures';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const queued = () => scanKeys('v1:notifications:*');

let scope = createScope();

beforeAll(async () => {
    const keys = await queued();
    if (keys.length > 0) await redis.del(...keys);
});

afterEach(async () => {
    const keys = [...(await queued()), ...(await scanKeys('otp:*'))];
    if (keys.length > 0) await redis.del(...keys);
    await scope.cleanup();
    scope = createScope();
});

const queueInOrder = async (...texts: string[]) => {
    for (const text of texts) {
        await enqueueNotification({ text, phone: '910000000000' });
        await wait(3);
    }
};

describe('message queue order', () => {
    it('sends the oldest message first', async () => {
        await queueInOrder('first', 'second', 'third');
        const sent: string[] = [];

        await processPendingNotifications('phone', async (item) => void sent.push(item.text));

        expect(sent).toEqual(['first', 'second', 'third']);
        expect(await queued()).toEqual([]);
    });

    it('sends an OTP queued during a reminder burst right after the message being sent', async () => {
        await queueInOrder('reminder 1', 'reminder 2', 'reminder 3');
        const sent: string[] = [];

        await processPendingNotifications('phone', async (item) => {
            sent.push(item.text);
            if (item.text === 'reminder 1') {
                await enqueueNotification({ text: 'otp', phone: '910000000001', urgent: true, expiresInSeconds: 300 });
            }
        });

        expect(sent).toEqual(['reminder 1', 'otp', 'reminder 2', 'reminder 3']);
    });

    it('wakes immediately for a doer notification while only OTPs jump the queue', async () => {
        const wake = vi.fn();
        const unsubscribe = onEnqueue(wake);
        try {
            await queueInOrder('scheduled');
            await enqueueNotification({ text: 'doer', phone: '910000000001', wakeImmediately: true });
            await enqueueNotification({ text: 'otp', phone: '910000000001', urgent: true });

            const sent: string[] = [];
            await processPendingNotifications('phone', async (item) => void sent.push(item.text));
            expect(wake.mock.calls).toEqual([[false], [true], [true]]);
            expect(sent).toEqual(['otp', 'scheduled', 'doer']);
        } finally {
            unsubscribe();
        }
    });

    it('keeps the subject with the email copy only', async () => {
        const subject = 'Task Assigned — Example Org';
        await enqueueNotification({ text: 'both', phone: '910000000002', email: 'someone@example.com', subject });
        const phone = vi.fn().mockResolvedValue(undefined);
        const email = vi.fn().mockResolvedValue(undefined);

        await processPendingNotifications('phone', phone);
        await processPendingNotifications('email', email);

        expect(phone).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: '910000000002' }));
        expect(phone.mock.calls[0]![0]).not.toHaveProperty('subject');
        expect(email).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ to: 'someone@example.com', subject }));
        expect(Date.parse(phone.mock.calls[0]![0].expired_at)).toBeGreaterThan(Date.now());
        expect(email.mock.calls[0]![0].expired_at).toBe(phone.mock.calls[0]![0].expired_at);
        const record = email.mock.calls[0]![0];
        expect(Object.keys(record)).toEqual([
            'id',
            'to',
            'text',
            'subject',
            'fail_count',
            'sent_at',
            'expired_at',
            'created_at',
            'updated_at',
        ]);
        expect(record.updated_at).toBe(record.created_at);
    });
});

describe('stale messages', () => {
    it('drops a message that expired before it could be sent', async () => {
        await enqueueNotification({ text: 'old otp', phone: '910000000003', expiresInSeconds: 1 });
        await wait(1200);
        const sent: string[] = [];

        await processPendingNotifications('phone', async (item) => void sent.push(item.text));

        expect(sent).toEqual([]);
        expect(await queued()).toEqual([]);
    });

    it('checks the stored expiry before delivery even if the Redis key still exists', async () => {
        await enqueueNotification({ text: 'past deadline', phone: '910000000004' });
        const [key] = await queued();
        const item: NotificationItem = JSON.parse((await redis.get(key!))!);
        item.expired_at = new Date(Date.now() - 1000).toISOString();
        await redis.set(key!, JSON.stringify(item), 'KEEPTTL');

        const send = vi.fn().mockResolvedValue(undefined);
        await processPendingNotifications('phone', send);

        expect(send).not.toHaveBeenCalled();
        expect(await redis.exists(key!)).toBe(0);
    });

    it('keeps a failed message for a retry with its own expiry', async () => {
        await enqueueNotification({ text: 'retry me', phone: '910000000004', expiresInSeconds: 60 });

        await processPendingNotifications('phone', async () => {
            throw new Error('Offline');
        });

        const [key] = await queued();
        const item: NotificationItem = JSON.parse((await redis.get(key!))!);
        expect(item.fail_count).toBe(1);
        expect(await redis.ttl(key!)).toBeGreaterThan(0);
        expect(await redis.ttl(key!)).toBeLessThanOrEqual(60);
    });

    it('does not bring back a message that expired while it was being sent', async () => {
        await enqueueNotification({ text: 'slow failure', phone: '910000000005', expiresInSeconds: 1 });

        await processPendingNotifications('phone', async () => {
            await wait(1200);
            throw new Error('Timed out');
        });

        expect(await queued()).toEqual([]);
    });

    it('gives up after five failed attempts', async () => {
        await enqueueNotification({ text: 'never works', phone: '910000000006' });
        const fail = async () => {
            throw new Error('Rejected');
        };

        for (let attempt = 0; attempt < 5; attempt++) await processPendingNotifications('phone', fail);

        expect(await queued()).toEqual([]);
    });

    it('never keeps a message longer than a day', async () => {
        await enqueueNotification({ text: 'too long', phone: '910000000007', expiresInSeconds: 10 * 24 * 60 * 60 });

        const [key] = await queued();
        expect(await redis.ttl(key!)).toBeLessThanOrEqual(24 * 60 * 60);
    });
});

describe('an OTP request', () => {
    it('is sent before messages that were already waiting, and expires with the code', async () => {
        const employee = await createEmployee(scope, 'otp queue');
        const { phone } = await prisma.employee.findUniqueOrThrow({
            where: { id: employee.id },
            select: { phone: true },
        });
        await queueInOrder('reminder 1', 'reminder 2');

        const { expiresAt } = await issueOtp(phone);

        const [urgentKey] = await scanKeys('v1:notifications:phone:urgent:*');
        expect(await redis.ttl(urgentKey!)).toBeGreaterThan(0);
        expect(await redis.ttl(urgentKey!)).toBeLessThanOrEqual(expiresAt - Math.floor(Date.now() / 1000));
        const sent: string[] = [];
        await processPendingNotifications('phone', async (item) => void sent.push(item.text));
        expect(sent).toHaveLength(3);
        expect(sent[0]).toMatch(/^Signin: OTP is \d{4},/);
    });
});
