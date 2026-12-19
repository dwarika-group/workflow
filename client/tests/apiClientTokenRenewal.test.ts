import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';

const unauthorized = () =>
    new Response(JSON.stringify({ success: false, message: 'Authentication is required here.' }), { status: 401 });
const ok = () => new Response(JSON.stringify({ success: true, data: { urls: ['/x'] } }), { status: 200 });

const certificateMismatch = () =>
    new Response(
        JSON.stringify({
            success: false,
            message: 'Invalid or missing app certificate.',
            data: { restriction: 'BUILD_OUTDATED' },
        }),
        { status: 401 },
    );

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

    it('reports a certificate mismatch on every API path without renewing or expiring the session', async () => {
        const { api, apiInterceptor, refresher, fetchMock } = await setup();
        const onAvailability = vi.fn();
        const onExpired = vi.fn();
        apiInterceptor.subscribeAvailability(onAvailability);
        apiInterceptor.subscribeSessionExpired(onExpired);
        fetchMock.mockImplementation(async () => certificateMismatch());

        await expect(api.get('/things')).resolves.toMatchObject({ httpStatus: 401 });
        await expect(api.post('/public', {}, false)).resolves.toMatchObject({ httpStatus: 401 });
        await expect(api.upload('/things/upload', new FormData())).resolves.toMatchObject({ httpStatus: 401 });
        await expect(api.file('/things/file')).resolves.toBeNull();

        expect(onAvailability.mock.calls).toEqual(Array.from({ length: 4 }, () => ['BUILD_OUTDATED']));
        expect(refresher).not.toHaveBeenCalled();
        expect(onExpired).not.toHaveBeenCalled();
    });

    it('signals recovery on success without waiting and ignores an unsuccessful API response', async () => {
        const { api, apiInterceptor, fetchMock } = await setup();
        const onAvailability = vi.fn();
        apiInterceptor.subscribeAvailability(onAvailability);
        fetchMock
            .mockResolvedValueOnce(certificateMismatch())
            .mockResolvedValueOnce(new Response(JSON.stringify({ success: false }), { status: 422 }))
            .mockResolvedValueOnce(ok());

        await api.get('/things');
        await api.get('/things');
        expect(onAvailability).toHaveBeenCalledExactlyOnceWith('BUILD_OUTDATED');
        await api.get('/things');
        expect(onAvailability).toHaveBeenLastCalledWith(null);
        expect(onAvailability).toHaveBeenCalledTimes(2);
    });

    it('recognizes an update during session refresh and signals recovery on a successful refresh', async () => {
        const { apiInterceptor, fetchMock } = await setup();
        const { AuthService } = await import('services/AuthService');
        const onAvailability = vi.fn();
        apiInterceptor.subscribeAvailability(onAvailability);
        fetchMock
            .mockResolvedValueOnce(certificateMismatch())
            .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, data: { employee_id: 'employee' } })))
            .mockResolvedValueOnce(
                new Response(
                    JSON.stringify({ success: true, data: { employee: { id: 'employee', name: 'Employee' } } }),
                ),
            );

        await expect(AuthService.refreshToken()).resolves.toEqual({ success: false, networkError: true });
        await expect(AuthService.refreshToken()).resolves.toMatchObject({ success: true });
        expect(onAvailability.mock.calls).toEqual([['BUILD_OUTDATED'], [null]]);
    });

    it.each([429, 500, 503])('defers session expiry when refresh returns a temporary %s response', async (status) => {
        const { api, apiInterceptor, fetchMock } = await setup();
        const { AuthService } = await import('services/AuthService');
        const expired = vi.fn();
        const limited = vi.fn();
        apiInterceptor.subscribeSessionExpired(expired);
        apiInterceptor.subscribeRateLimit(limited);
        apiInterceptor.setTokenRefresher(async () => {
            const refresh = await AuthService.refreshToken();
            return !refresh.success && refresh.networkError ? 'deferred' : refresh.success;
        });
        const releaseAt = Math.floor(Date.now() / 1000) + 60;
        fetchMock.mockResolvedValueOnce(unauthorized()).mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    success: false,
                    message: 'Please wait.',
                    data: { restriction: 'QUOTA_EXHAUSTED', release_at: releaseAt },
                }),
                { status },
            ),
        );

        await expect(api.get('/things')).resolves.toMatchObject({ message: 'Please wait before trying again.' });
        expect(expired).not.toHaveBeenCalled();
        if (status === 429) expect(limited).toHaveBeenCalledWith(new Date(releaseAt * 1000), 'Please wait.');
    });

    it('uses the server rejection to require sign-in again', async () => {
        const { fetchMock } = await setup();
        const { AuthService } = await import('services/AuthService');
        fetchMock.mockResolvedValueOnce(unauthorized());
        await expect(AuthService.refreshToken()).resolves.toEqual({ success: false });
    });

    it('distinguishes an offline request from an unavailable server', async () => {
        const { api, apiInterceptor, fetchMock } = await setup();
        const onAvailability = vi.fn();
        apiInterceptor.subscribeAvailability(onAvailability);
        vi.stubGlobal('navigator', { onLine: false });
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        await expect(api.get('/things')).resolves.toMatchObject({ message: 'Please check your internet connection.' });
        expect(onAvailability).toHaveBeenCalledExactlyOnceWith('INTERNET_DOWN');

        vi.stubGlobal('navigator', { onLine: true });
        fetchMock.mockResolvedValueOnce(new Response('Service unavailable', { status: 503 }));
        await expect(api.get('/things')).resolves.toMatchObject({ httpStatus: 503 });
        expect(onAvailability).toHaveBeenLastCalledWith('SERVER_DOWN');

        fetchMock.mockResolvedValueOnce(new Response('Unexpected response', { status: 500 }));
        await expect(api.get('/things')).resolves.toMatchObject({ httpStatus: 500 });
        expect(onAvailability).toHaveBeenCalledTimes(2);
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
