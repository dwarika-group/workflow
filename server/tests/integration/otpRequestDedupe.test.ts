import { describe, it, expect, afterEach, vi } from 'vitest';
import { redis } from 'config/cache.config';
import { issueOtp } from 'modules/authenticate/otp/otp.service';
import { verify } from 'modules/authenticate/otp/otp.store';
import { createScope, createEmployee } from '../fixtures';

const sent = vi.hoisted(() => [] as { phone: string; text: string }[]);

vi.mock('util/notification.util', () => ({
    enqueueNotification: (message: { phone: string; text: string }) => {
        sent.push(message);
        return Promise.resolve(true);
    },
    toWhatsappNumber: (_code: string, phone: string) => phone,
}));

let scope = createScope();
const phones: string[] = [];

const registeredPhone = async () => {
    const employee = await createEmployee(scope, 'otp dedupe');
    const row = await import('config/database.config').then(({ prisma }) =>
        prisma.employee.findUniqueOrThrow({ where: { id: employee.id }, select: { phone: true } }),
    );
    phones.push(row.phone);
    return row.phone;
};

const codeOf = (phone: string) => redis.get(`otp:code:${phone}`);
const sendsTo = (phone: string) => sent.filter((message) => message.phone === phone).length;

afterEach(async () => {
    for (const phone of phones.splice(0)) {
        await redis.del(
            `otp:code:${phone}`,
            `otp:verify:count:${phone}`,
            `otp:verify:block:${phone}`,
            `otp:request:count:${phone}`,
            `otp:request:block:${phone}`,
            `otp:request:lock:${phone}`,
        );
    }
    sent.length = 0;
    await scope.cleanup();
    scope = createScope();
});

describe('OTP request de-duplication', () => {
    it('sends one code for two requests made at the same time, and both get the same answer', async () => {
        const phone = await registeredPhone();

        const [first, second] = await Promise.all([issueOtp(phone), issueOtp(phone)]);

        expect(sendsTo(phone)).toBe(1);
        expect(first.expiresAt).toBe(second.expiresAt);
        expect(await redis.get(`otp:request:count:${phone}`)).toBe('1');
    });

    it('keeps the first code valid when a quick second request comes in', async () => {
        const phone = await registeredPhone();
        await issueOtp(phone);
        const code = await codeOf(phone);

        await issueOtp(phone);

        expect(sendsTo(phone)).toBe(1);
        expect(await codeOf(phone)).toBe(code);
        await expect(verify(phone, code!)).resolves.toBeUndefined();
    });

    it('sends a new code straight after a successful sign-in', async () => {
        const phone = await registeredPhone();
        await issueOtp(phone);
        await verify(phone, (await codeOf(phone))!);

        await issueOtp(phone);

        expect(sendsTo(phone)).toBe(2);
        expect(await codeOf(phone)).not.toBeNull();
    });

    it('still answers an unregistered number with an error, not a duplicate success', async () => {
        await expect(Promise.all([issueOtp('7999999990'), issueOtp('7999999990')])).rejects.toMatchObject({
            code: 404,
        });
        expect(sendsTo('7999999990')).toBe(0);
    });
});
