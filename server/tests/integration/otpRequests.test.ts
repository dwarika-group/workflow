import { describe, it, expect, afterEach, vi } from 'vitest';
import { redis } from 'config/cache.config';
import { issueOtp, signinWithOtp } from 'modules/authenticate/otp/otp.service';
import { verify } from 'modules/authenticate/otp/otp.store';
import { createScope, createEmployee } from '../fixtures';

const sent = vi.hoisted(() => [] as { phone: string; text: string; subject?: string }[]);

vi.mock('util/notification.util', () => ({
    enqueueNotification: (message: { phone: string; text: string; subject?: string }) => {
        sent.push(message);
        return Promise.resolve(true);
    },
    toWhatsappNumber: (_code: string, phone: string) => phone,
}));

let scope = createScope();
const phones: string[] = [];

const registeredPhone = async () => {
    const employee = await createEmployee(scope, 'OTP sign-in');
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
            `otp:recent:${phone}`,
            `otp:version:${phone}`,
        );
    }
    vi.unstubAllEnvs();
    sent.length = 0;
    await scope.cleanup();
    scope = createScope();
});

describe('OTP replacement and quotas', () => {
    it('keeps exactly one code valid when two requests arrive together', async () => {
        const phone = await registeredPhone();
        await Promise.all([issueOtp(phone), issueOtp(phone)]);
        const latest = (await codeOf(phone))!;
        const codes = sent.map(({ text }) => text.match(/is (\d{4})/)![1]!);
        expect(new Set(codes).size).toBe(2);
        expect(codes).toContain(latest);
        await expect(
            verify(
                phone,
                codes.find((code) => code !== latest)!,
            ),
        ).rejects.toMatchObject({ code: 401 });
        await expect(verify(phone, latest)).resolves.toBeNull();
        await expect(verify(phone, latest)).rejects.toMatchObject({ expired: true });
    });

    it('replaces codes on consecutive requests and refuses a fourth request', async () => {
        const phone = await registeredPhone();
        await issueOtp(phone);
        const first = (await codeOf(phone))!;
        await issueOtp(phone);
        const second = (await codeOf(phone))!;
        await issueOtp(phone);
        const latest = (await codeOf(phone))!;
        expect(new Set([first, second, latest]).size).toBe(3);
        await expect(issueOtp(phone)).rejects.toMatchObject({ code: 429 });
        for (const code of [first, second]) await expect(verify(phone, code)).rejects.toMatchObject({ code: 401 });
        await expect(verify(phone, latest)).resolves.toBeNull();
    });

    it('signs in with the latest code using the real employee lookup', async () => {
        vi.stubEnv('ORG_NAME', 'Example Org');
        vi.stubEnv('JWT_ACCESS_SECRET', 'otp-integration-access');
        vi.stubEnv('JWT_REFRESH_SECRET', 'otp-integration-refresh');
        const phone = await registeredPhone();
        const employeeId = scope.employeeIds.at(-1)!;
        const device = 'otp-integration-device';
        try {
            await issueOtp(phone);
            expect(sent.find((message) => message.phone === phone)?.subject).toBe('Signin OTP — Example Org');
            const result = await signinWithOtp(phone, (await codeOf(phone))!, device);
            expect(result.data.employee_id).toBe(employeeId);
            expect(result.data).not.toHaveProperty('employee');
            expect(result.auth.access_token).toBeTruthy();
            expect(result.auth.refresh_token).toBeTruthy();
            await expect(issueOtp(phone)).resolves.toHaveProperty('expiresAt');
            expect(sendsTo(phone)).toBe(2);
        } finally {
            await redis.del(`refresh:${employeeId}:${device}`, `user:${employeeId}:v3`, `perms:${employeeId}`);
        }
    });

    it('still answers an unregistered number with an error, not a duplicate success', async () => {
        await expect(Promise.all([issueOtp('7999999990'), issueOtp('7999999990')])).rejects.toMatchObject({
            code: 404,
        });
        expect(sendsTo('7999999990')).toBe(0);
    });
});
