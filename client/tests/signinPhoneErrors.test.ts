import { afterEach, describe, it, expect, vi } from 'vitest';

const failure = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify({ success: false, ...body }), { status });

async function requestOtpWith(response: Response) {
    vi.resetModules();
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => response),
    );
    vi.stubGlobal('document', { cookie: '' });
    const { AuthService } = await import('services/AuthService');
    return AuthService.requestOTP({ phone: '7029015143' });
}

describe('signin phone errors', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('marks a number the server rejects as a phone error', async () => {
        for (const [status, message] of [
            [404, 'This number is not registered.'],
            [403, 'Your account has been deactivated.'],
            [422, 'Enter a valid phone number.'],
        ] as const) {
            const res = await requestOtpWith(failure(status, { message, error: { phone: [message] } }));
            expect(res, String(status)).toEqual({ success: false, message, phoneRejected: true });
        }
    });

    it('keeps errors that are not about the number out of the phone field', async () => {
        for (const [status, body] of [
            [401, { message: 'Invalid or missing app certificate.', data: { restriction: 'BUILD_OUTDATED' } }],
            [400, { message: 'Your device clock is 5 minutes behind.', data: { restriction: 'CLOCK_SKEWED' } }],
            [
                429,
                {
                    message: 'You have requested too many OTPs recently.',
                    data: { restriction: 'QUOTA_EXHAUSTED', release_at: 4102444800 },
                },
            ],
            [404, { message: 'Route not found.' }],
            [500, { message: 'Internal server error.' }],
        ] as const) {
            const res = await requestOtpWith(failure(status, body));
            expect(res, String(status)).toEqual({ success: false, message: body.message, phoneRejected: false });
        }
    });
});
