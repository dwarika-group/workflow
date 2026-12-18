import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import jwt from 'jsonwebtoken';
import type { Request, Response } from 'express';

const { stored, readRefresh } = vi.hoisted(() => ({
    stored: new Map<string, string>(),
    readRefresh: vi.fn<(key: string) => string | null>(),
}));

vi.mock('config/cache.config', () => ({
    redis: { get: async (key: string) => readRefresh(key), set: async () => 'OK', del: async () => 1 },
    jitter: (n: number) => n,
    dropByPattern: async () => undefined,
}));
vi.mock('util/user.util', () => ({ resolveUser: async (id: string) => ({ id, deleted_at: null }) }));

import { cookieValues, verifyAccess, verifyFirst } from 'util/token.util';
import { refresh } from 'middleware/token.middleware';

const PREVIOUS_REFRESH_PATH = '/api/v1/authenticate/token';
const REFRESH_PATH = `${PREVIOUS_REFRESH_PATH}/refresh`;
const REVOKE_PATH = `${PREVIOUS_REFRESH_PATH}/revoke`;
const FOREIGN_DOMAINS = ['staging.workflow.example.com', 'workflow.example.com', 'example.com'];

const sign = (secret: string, type: 'access' | 'refresh') =>
    jwt.sign({ id: 'emp-1', device: 'dev-1', type, session_id: 'session', session_expires_at: 4102444800 }, secret);

const run = async (cookieHeader: string) => {
    const req = {
        headers: { cookie: cookieHeader },
        cookies: {},
        method: 'POST',
        originalUrl: '/token/refresh',
        hostname: 'api.staging.workflow.example.com',
    } as unknown as Request;
    const res = { status: vi.fn(), json: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response & {
        status: ReturnType<typeof vi.fn>;
        json: ReturnType<typeof vi.fn>;
        cookie: ReturnType<typeof vi.fn>;
        clearCookie: ReturnType<typeof vi.fn>;
    };
    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);
    const next = vi.fn();
    await refresh(req, res, next);
    return { req, res, next };
};

describe('duplicate auth cookies', () => {
    beforeEach(() => {
        vi.stubEnv('JWT_ACCESS_SECRET', 'this-environment-access');
        vi.stubEnv('JWT_REFRESH_SECRET', 'this-environment-refresh');
        stored.clear();
        readRefresh.mockImplementation((key) => stored.get(key) ?? null);
    });
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('reads every value of a cookie in order', () => {
        expect(cookieValues('access=a1; csrf=x; access=a2', 'access')).toEqual(['a1', 'a2']);
        expect(cookieValues('refresh_old=z; csrf=x', 'refresh')).toEqual([]);
        expect(cookieValues(undefined, 'access')).toEqual([]);
    });

    it('uses the first token this environment can verify', async () => {
        const foreign = sign('another-environment-access', 'access');
        const own = sign('this-environment-access', 'access');
        await expect(verifyFirst([foreign, own], verifyAccess)).resolves.toMatchObject({ token: own });
        await expect(verifyFirst([foreign], verifyAccess)).rejects.toMatchObject({
            message: 'This token is invalid.',
            code: 401,
        });
        await expect(verifyFirst([], verifyAccess)).rejects.toMatchObject({ code: 401 });
    });

    it('refreshes with its own refresh cookie when another environment sends one first', async () => {
        const foreign = sign('another-environment-refresh', 'refresh');
        const own = sign('this-environment-refresh', 'refresh');
        stored.set('v1:authenticate:token:refresh:emp-1:dev-1', own);

        const { req, next, res } = await run(`refresh=${foreign}; csrf=abc; refresh=${own}`);

        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
        expect(req.cookies.refresh).toBe(own);
        expect(res.clearCookie.mock.calls).toEqual(
            expect.arrayContaining(
                FOREIGN_DOMAINS.flatMap((domain) => [
                    ['refresh', { domain, path: REFRESH_PATH }],
                    ['refresh', { domain, path: REVOKE_PATH }],
                    ['refresh', { domain, path: PREVIOUS_REFRESH_PATH }],
                ]),
            ),
        );
        expect(res.cookie).toHaveBeenCalledWith('refresh', own, expect.objectContaining({ path: REFRESH_PATH }));
        expect(res.cookie.mock.calls[0]![2]).not.toHaveProperty('domain');
    });

    it('scopes a single valid refresh cookie to refresh and revoke without extending its expiry', async () => {
        const own = jwt.sign(
            { id: 'emp-1', device: 'dev-1', type: 'refresh', session_id: 'session', session_expires_at: 4102444800 },
            'this-environment-refresh',
            {
                expiresIn: '1h',
            },
        );
        stored.set('v1:authenticate:token:refresh:emp-1:dev-1', own);

        const { next, res } = await run(`refresh=${own}`);

        expect(next).toHaveBeenCalledOnce();
        expect(res.clearCookie).toHaveBeenCalledWith('refresh', { path: PREVIOUS_REFRESH_PATH });
        expect(res.cookie).toHaveBeenCalledWith('refresh', own, expect.objectContaining({ path: REFRESH_PATH }));
        expect(res.cookie).toHaveBeenCalledWith('refresh', own, expect.objectContaining({ path: REVOKE_PATH }));
        for (const [, , options] of res.cookie.mock.calls) expect(options.maxAge).toBeLessThanOrEqual(3_600_000);
    });

    it('reports a refresh-store outage without clearing cookies or expiring the session', async () => {
        readRefresh.mockImplementationOnce(() => {
            throw new Error('Redis unavailable');
        });
        const own = sign('this-environment-refresh', 'refresh');
        const foreign = sign('another-environment-refresh', 'refresh');
        const { next, res } = await run(`refresh=${own}; refresh=${foreign}`);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(503);
        expect(res.clearCookie).not.toHaveBeenCalled();
    });

    it('still refuses when no refresh cookie belongs to this environment', async () => {
        const { next, res } = await run(`refresh=${sign('another-environment-refresh', 'refresh')}`);

        expect(next).not.toHaveBeenCalled();
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.clearCookie.mock.calls).toEqual(
            expect.arrayContaining(
                FOREIGN_DOMAINS.flatMap((domain) => [
                    ['refresh', { domain, path: REFRESH_PATH }],
                    ['refresh', { domain, path: REVOKE_PATH }],
                    ['refresh', { domain, path: PREVIOUS_REFRESH_PATH }],
                ]),
            ),
        );
    });
});
