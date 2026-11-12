import { describe, it, expect, afterEach, vi } from 'vitest';
import { sendMaytapiMessage } from 'job/notification.job';

const item = { id: '1', to: '910000000000', text: 'Your OTP is 1234', sent_at: null, fail_count: 0 };

const respond = (status: number, body: string) =>
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response(body, { status })),
    );

afterEach(() => vi.unstubAllGlobals());

describe('sending a WhatsApp message through Maytapi', () => {
    it('counts an accepted message as sent', async () => {
        respond(200, JSON.stringify({ success: true, data: { msgId: 'm1' } }));
        await expect(sendMaytapiMessage(item)).resolves.toBeUndefined();
    });

    it('counts a refused message as failed even when the status is 200', async () => {
        respond(200, JSON.stringify({ success: false, message: 'Phone is not connected' }));
        await expect(sendMaytapiMessage(item)).rejects.toThrow('Maytapi refused the message: Phone is not connected');
    });

    it('counts an error status as failed', async () => {
        respond(500, 'Internal error');
        await expect(sendMaytapiMessage(item)).rejects.toThrow('Maytapi responded 500');
    });

    it('gives up on a request that hangs', async () => {
        const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
            expect(init.signal).toBeInstanceOf(AbortSignal);
            return new Response('{}', { status: 200 });
        });
        vi.stubGlobal('fetch', fetchMock);
        await sendMaytapiMessage(item);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
