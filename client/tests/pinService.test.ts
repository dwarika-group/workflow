import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PinService } from 'services/PinService';

const fake = vi.hoisted(() => ({ apiCall: vi.fn() }));
vi.mock('services/apiClient', () => ({
    apiCall: fake.apiCall,
    ApiEndpoint: {
        auth: Object.fromEntries(
            [
                'pinSetup',
                'pinVerify',
                'pinRequestOtp',
                'pinVerifyOtp',
                'pinChange',
                'pinReset',
                'pinRemove',
                'pinPing',
            ].map((key) => [key, key]),
        ),
    },
}));

beforeEach(() => {
    fake.apiCall.mockReset().mockResolvedValue({ success: true, data: { locked_at: '2026-11-19T00:00:00.000Z' } });
});

describe('PIN API requests', () => {
    it('preserves leading zeroes when setting and verifying PINs', async () => {
        await PinService.setup('0007', '0007', 'setup-proof');
        await PinService.verify('0007');
        expect(fake.apiCall.mock.calls).toEqual([
            ['pinSetup', { body: { pin: { entry_1: 7, entry_2: 7 }, verification: 'setup-proof' } }],
            ['pinVerify', { body: { pin: '0007' } }],
        ]);
    });

    it('rejects incomplete entries before converting them to numbers', async () => {
        await expect(PinService.setup('', '0000', 'setup-proof')).rejects.toThrow('PIN must be 4 digits.');
        await expect(PinService.save('RESET', '0007', '7', 'reset-proof')).rejects.toThrow('PIN must be 4 digits.');
        expect(fake.apiCall).not.toHaveBeenCalled();
    });

    it.each(['SETUP', 'CHANGE', 'RESET', 'REMOVE'] as const)(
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
        await PinService.save('CHANGE', '0123', '0123', 'change-proof');
        await PinService.save('RESET', '0456', '0456', 'reset-proof');
        fake.apiCall.mockResolvedValueOnce({ success: true, message: 'PIN removed successfully.' });
        await expect(PinService.remove('remove-proof')).resolves.toBe('PIN removed successfully.');
        expect(fake.apiCall.mock.calls).toEqual([
            ['pinChange', { body: { pin: { entry_1: 123, entry_2: 123 }, verification: 'change-proof' } }],
            ['pinReset', { body: { pin: { entry_1: 456, entry_2: 456 }, verification: 'reset-proof' } }],
            ['pinRemove', { body: { verification: 'remove-proof' } }],
        ]);
    });

    it('never enables offline queueing for PINs, OTPs or verification proofs', async () => {
        await PinService.setup('0123', '0123', 'setup-proof');
        await PinService.verify('0123');
        await PinService.requestOtp('CHANGE');
        await PinService.verifyOtp('CHANGE', '0001');
        await PinService.save('CHANGE', '0123', '0123', 'proof');
        fake.apiCall.mockResolvedValueOnce({ success: true, message: 'PIN removed successfully.' });
        await PinService.remove('proof');
        expect(fake.apiCall.mock.calls.every(([, options]) => !options?.queueOnOffline)).toBe(true);
    });

    it('sends an authenticated lock undo request without a body or offline queueing', async () => {
        await PinService.ping();
        expect(fake.apiCall).toHaveBeenCalledExactlyOnceWith('pinPing');
    });

    it('rejects denied and network-failed operations instead of treating them as successful unlocks', async () => {
        fake.apiCall.mockResolvedValueOnce({ success: false, message: 'Incorrect PIN.' });
        await expect(PinService.verify('0000')).rejects.toThrow('Incorrect PIN.');
        fake.apiCall.mockRejectedValueOnce(new Error('Network unavailable'));
        await expect(PinService.verify('0000')).rejects.toThrow('Network unavailable');
    });

    it.each([{ locked_at: null }, { locked_at: 'invalid date' }, {}])(
        'rejects malformed account locking metadata: %j',
        async (data) => {
            fake.apiCall.mockResolvedValue({ success: true, data });
            await expect(PinService.verify('0000')).rejects.toThrow('Could not check account locking.');
        },
    );
});
