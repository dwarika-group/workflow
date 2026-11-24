import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';

const unauthorized = () =>
    new Response(JSON.stringify({ success: false, message: 'Authentication is required here.' }), { status: 401 });
const ok = () => new Response(JSON.stringify({ success: true, data: { urls: ['/x'] } }), { status: 200 });

async function setup(options: { refreshSucceeds?: boolean; session?: 'ok' | 'fresh' } = {}) {
    const { refreshSucceeds = true, session = 'ok' } = options;
    vi.resetModules();
    const { api, apiInterceptor } = await import('services/apiClient');

    let tokenValid = false;
    const refresher = vi.fn(async () => {
        if (refreshSucceeds) tokenValid = true;
        return refreshSucceeds;
    });
    const fetchMock = vi.fn(async () => (tokenValid ? ok() : unauthorized()));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('document', { cookie: '' });

    apiInterceptor.setTokenRefresher(refresher);
    if (session === 'ok') apiInterceptor.resetSession();

    return { api, apiInterceptor, refresher, fetchMock };
}

describe('api token renewal', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('renews the token and retries a JSON request that gets a 401', async () => {
        const { api, refresher, fetchMock } = await setup();
        const res = await api.get('/things');
        expect(res.success).toBe(true);
        expect(refresher).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('renews the token and retries an upload that gets a 401', async () => {
        const { api, refresher, fetchMock } = await setup();
        const res = await api.upload('/things/upload', new FormData());
        expect(res.success).toBe(true);
        expect(res.httpStatus).toBe(200);
        expect(refresher).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('shares one refresh across concurrent uploads and requests that all get a 401', async () => {
        const { api, refresher } = await setup();
        const results = await Promise.all([
            api.upload('/a', new FormData()),
            api.upload('/b', new FormData()),
            api.get('/c'),
        ]);
        expect(results.every((r) => r.success)).toBe(true);
        expect(refresher).toHaveBeenCalledTimes(1);
    });

    it('does not send an upload once the session is known to be expired', async () => {
        const { api, apiInterceptor, fetchMock } = await setup();
        apiInterceptor.forceExpire();
        const res = await api.upload('/things/upload', new FormData());
        expect(res).toEqual({ success: false, message: 'Your session has expired.' });
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('reports an expired session when the refresh fails during an upload', async () => {
        const { api, apiInterceptor, refresher, fetchMock } = await setup({ refreshSucceeds: false });
        const onExpired = vi.fn();
        apiInterceptor.subscribeSessionExpired(onExpired);
        const res = await api.upload('/things/upload', new FormData());
        expect(res).toEqual({ success: false, message: 'Your session has expired.' });
        expect(refresher).toHaveBeenCalledTimes(1);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(onExpired).toHaveBeenCalledTimes(1);
    });

    it('keeps the session when a refresh is deferred during an app update', async () => {
        const { api, apiInterceptor, refresher } = await setup();
        const onExpired = vi.fn();
        apiInterceptor.subscribeSessionExpired(onExpired);
        apiInterceptor.setTokenRefresher(vi.fn().mockResolvedValue('deferred'));

        const [request, upload] = await Promise.all([api.get('/things'), api.upload('/upload', new FormData())]);
        expect(request).toEqual({ success: false, message: 'Please wait before trying again.' });
        expect(upload).toEqual(request);
        expect(onExpired).not.toHaveBeenCalled();

        apiInterceptor.setTokenRefresher(refresher);
        apiInterceptor.resetSession();
        await expect(api.get('/things')).resolves.toMatchObject({ success: true });
    });

    it('never waits for or triggers a token for an unauthenticated upload', async () => {
        const { api, refresher, fetchMock } = await setup({ session: 'fresh' });
        const res = await api.upload('/public/upload', new FormData(), 'POST', false);
        expect(res.httpStatus).toBe(401);
        expect(refresher).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});

beforeEach(() => {
    vi.unstubAllGlobals();
});
