import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PinService } from 'services/PinService';

const fake = vi.hoisted(() => ({ apiCall: vi.fn() }));
vi.mock('services/apiClient', () => ({
    apiCall: fake.apiCall,
    ApiEndpoint: {
        auth: Object.fromEntries(
            [
                'pinStatus',
                'pinSetup',
                'pinVerify',
                'pinRequestOtp',
                'pinVerifyOtp',
                'pinChange',
                'pinReset',
                'pinRemove',
            ].map((key) => [key, key]),
        ),
    },
}));

beforeEach(() => {
    fake.apiCall
        .mockReset()
        .mockResolvedValue({ success: true, data: { pin_enabled: true, pin_updated_at: '2026-11-19T00:00:00.000Z' } });
});

describe('PIN API requests', () => {
    it('checks status without sending a PIN', async () => {
        await PinService.status();
        expect(fake.apiCall).toHaveBeenCalledExactlyOnceWith('pinStatus');
    });

    it('preserves leading zeroes when setting and verifying PINs', async () => {
        await PinService.setup('0007', 'setup-proof');
        await PinService.verify('0007');
        expect(fake.apiCall.mock.calls).toEqual([
            ['pinSetup', { body: { pin: '0007', proof: 'setup-proof' } }],
            ['pinVerify', { body: { pin: '0007' } }],
        ]);
    });

    it.each(['setup', 'change', 'reset', 'remove'] as const)(
        'binds %s OTP requests and verification to the action',
        async (action) => {
            await PinService.requestOtp(action);
            await PinService.verifyOtp(action, '0012');
            expect(fake.apiCall.mock.calls).toEqual([
                ['pinRequestOtp', { body: { action } }],
                ['pinVerifyOtp', { body: { action, otp: '0012' } }],
            ]);
        },
    );

    it('sends the single-use proof to the matching change, reset or removal endpoint', async () => {
        await PinService.save('change', '0123', 'change-proof');
        await PinService.save('reset', '0456', 'reset-proof');
        await PinService.remove('remove-proof');
        expect(fake.apiCall.mock.calls).toEqual([
            ['pinChange', { body: { pin: '0123', proof: 'change-proof' } }],
            ['pinReset', { body: { pin: '0456', proof: 'reset-proof' } }],
            ['pinRemove', { body: { proof: 'remove-proof' } }],
        ]);
    });

    it('never enables offline queueing for PINs, OTPs or verification proofs', async () => {
        await PinService.setup('0123', 'setup-proof');
        await PinService.verify('0123');
        await PinService.requestOtp('change');
        await PinService.verifyOtp('change', '0001');
        await PinService.save('change', '0123', 'proof');
        await PinService.remove('proof');
        expect(fake.apiCall.mock.calls.every(([, options]) => !options?.queueOnOffline)).toBe(true);
    });

    it('rejects denied and network-failed operations instead of treating them as successful unlocks', async () => {
        fake.apiCall.mockResolvedValueOnce({ success: false, message: 'Incorrect PIN.' });
        await expect(PinService.verify('0000')).rejects.toThrow('Incorrect PIN.');
        fake.apiCall.mockRejectedValueOnce(new Error('Network unavailable'));
        await expect(PinService.verify('0000')).rejects.toThrow('Network unavailable');
    });

    it.each([
        { pin_enabled: true, pin_updated_at: null },
        { pin_enabled: true, pin_updated_at: 'invalid date' },
        { pin_enabled: 'false', pin_updated_at: null },
        { pin_updated_at: null },
    ])('rejects malformed account locking metadata: %j', async (data) => {
        fake.apiCall.mockResolvedValue({ success: true, data });
        await expect(PinService.status()).rejects.toThrow('Could not check account locking.');
    });
});
