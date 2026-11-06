import { describe, it, expect, vi } from 'vitest';
import { issueOtp } from 'modules/authenticate/otp/otp.service';

const { DEACTIVATED_PHONE } = vi.hoisted(() => ({ DEACTIVATED_PHONE: '7000000001' }));

vi.mock('modules/authenticate/otp/otp.store', () => ({
    checkQuota: async () => null,
    claimRequest: async () => ({ claimed: true, expiresAt: 0 }),
    releaseRequest: async () => undefined,
    trackGenRequest: async () => null,
    generate: () => '1234',
    store: async () => 0,
    verify: async () => undefined,
}));
vi.mock('modules/authenticate/otp/otp.model', () => ({
    findEmployeeByPhone: async (phone: string) =>
        phone === DEACTIVATED_PHONE ? { phone, phone_code: '+91', email: null, deleted_at: new Date() } : null,
    findEmployeeWithPermissionsByPhone: async () => null,
}));
vi.mock('util/notification.util', () => ({ enqueueNotification: () => undefined, toWhatsappNumber: () => '' }));
vi.mock('util/token.util', () => ({
    cachePermissions: async () => undefined,
    cacheUser: async () => undefined,
    generateTokens: async () => ({}),
    revokeRefreshToken: async () => undefined,
}));
vi.mock('util/user.util', () => ({ buildUserShape: () => ({}) }));

describe('OTP request errors', () => {
    it('ties an unregistered number to the phone field', async () => {
        await expect(issueOtp('7000000000')).rejects.toMatchObject({
            code: 404,
            message: 'This number is not registered.',
            error: { phone: ['This number is not registered.'] },
        });
    });

    it('ties a deactivated account to the phone field', async () => {
        await expect(issueOtp(DEACTIVATED_PHONE)).rejects.toMatchObject({
            code: 403,
            message: 'Your account has been deactivated.',
            error: { phone: ['Your account has been deactivated.'] },
        });
    });
});
