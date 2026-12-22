import { describe, it, expect, afterEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';

const { set } = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock('config/cache.config', () => ({
    redis: { set },
    jitter: (n: number) => n,
    dropByPattern: async () => undefined,
}));

type CookieCall = { kind: 'set' | 'clear'; name: string; domain?: string; path?: string };

const recorder = () => {
    const calls: CookieCall[] = [];
    const res = {
        cookie: (name: string, _value: string, options: { domain?: string; path?: string }) =>
            calls.push({ kind: 'set', name, domain: options.domain, path: options.path }),
        clearCookie: (name: string, options: { domain?: string; path?: string }) =>
            calls.push({ kind: 'clear', name, domain: options.domain, path: options.path }),
    } as unknown as Response;
    return { res, calls };
};

const loadCookies = async (domain: string) => {
    vi.resetModules();
    vi.stubEnv('CLIENT_DOMAIN', domain);
    return import('modules/authenticate/authenticate.cookies');
};

const PREVIOUS_REFRESH_PATH = '/api/v1/authenticate/token';
const REFRESH_PATH = `${PREVIOUS_REFRESH_PATH}/refresh`;
const REVOKE_PATH = `${PREVIOUS_REFRESH_PATH}/revoke`;

describe('auth cookie scope', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('keeps the signin tokens on the API host and shares only the CSRF cookie', async () => {
        const cookies = await loadCookies('workflow.example.com');
        const { res, calls } = recorder();
        cookies.setAccessCookie(res, 'access-token');
        cookies.setRefreshCookie(res, 'refresh-token');
        cookies.setCsrfCookie(res, 'csrf-token');
        expect(calls.filter((c) => c.kind === 'set')).toEqual([
            { kind: 'set', name: 'access', domain: undefined, path: '/' },
            { kind: 'set', name: 'refresh', domain: undefined, path: REFRESH_PATH },
            { kind: 'set', name: 'refresh', domain: undefined, path: REVOKE_PATH },
            { kind: 'set', name: 'csrf', domain: '.workflow.example.com', path: '/' },
        ]);
    });

    it.each(['365d', '365 days', '31536000'])(
        'uses the same configured lifetime for JWTs, cookies and Redis (%s)',
        async (ttl) => {
            vi.stubEnv('JWT_REFRESH_TTL', ttl);
            vi.stubEnv('JWT_ACCESS_TTL', '15m');
            vi.stubEnv('JWT_ACCESS_SECRET', 'test-access');
            vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh');
            const cookies = await loadCookies('');
            const { generateTokens } = await import('util/token.util');
            const { access_token, refresh_token } = await generateTokens({ id: 'employee' });
            const access = jwt.verify(access_token, 'test-access') as jwt.JwtPayload;
            const refresh = jwt.verify(refresh_token, 'test-refresh') as jwt.JwtPayload;
            expect(access.exp! - access.iat!).toBe(900);
            expect(refresh.exp! - refresh.iat!).toBe(31536000);
            expect(refresh.sid).toBe(access.sid);
            expect(set).toHaveBeenLastCalledWith(
                `v1:authenticate:token:refresh:employee:${refresh.sid}`,
                refresh_token,
                'EX',
                31536000,
            );

            const res = { cookie: vi.fn(), clearCookie: vi.fn() };
            cookies.setRefreshCookie(res as unknown as Response, refresh_token);
            cookies.setCsrfCookie(res as unknown as Response, 'csrf');
            expect(res.cookie.mock.calls.every(([, , options]) => options.maxAge === 31536000000)).toBe(true);
            expect(res.cookie).toHaveBeenCalledTimes(3);
        },
    );

    it('removes domain-wide signin cookies left by older versions', async () => {
        const cookies = await loadCookies('workflow.example.com');
        const { res, calls } = recorder();
        cookies.setAccessCookie(res, 'access-token');
        cookies.setRefreshCookie(res, 'refresh-token');
        cookies.clearAuthCookies(res);
        const domain = '.workflow.example.com';
        for (const path of [REFRESH_PATH, REVOKE_PATH, PREVIOUS_REFRESH_PATH]) {
            expect(calls).toContainEqual({ kind: 'clear', name: 'refresh', domain, path });
            expect(calls).toContainEqual({ kind: 'clear', name: 'refresh', domain: undefined, path });
        }
        expect(calls).toContainEqual({ kind: 'clear', name: 'access', domain, path: '/' });
        expect(calls).toContainEqual({ kind: 'clear', name: 'csrf', domain, path: '/' });
    });

    it('uses no domain at all for local development', async () => {
        const cookies = await loadCookies('');
        const { res, calls } = recorder();
        cookies.setAccessCookie(res, 'access-token');
        cookies.setRefreshCookie(res, 'refresh-token');
        cookies.setCsrfCookie(res, 'csrf-token');
        cookies.clearAuthCookies(res);
        expect(calls.every((c) => c.domain === undefined)).toBe(true);
        expect(calls.filter((c) => c.kind === 'clear').map((c) => [c.name, c.path])).toEqual([
            ['refresh', PREVIOUS_REFRESH_PATH],
            ['access', '/'],
            ['refresh', REFRESH_PATH],
            ['refresh', REVOKE_PATH],
            ['refresh', PREVIOUS_REFRESH_PATH],
            ['csrf', '/'],
        ]);
    });
});
