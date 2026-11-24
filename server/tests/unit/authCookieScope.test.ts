import { describe, it, expect, afterEach, vi } from 'vitest';
import type { Response } from 'express';

vi.mock('config/cache.config', () => ({ redis: {}, jitter: (n: number) => n, dropByPattern: async () => undefined }));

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
    vi.stubEnv('COOKIE_DOMAIN', domain);
    return import('modules/authenticate/authenticate.cookies');
};

const REFRESH_PATH = '/api/v1/authenticate/token/refresh';

describe('auth cookie scope', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('keeps the signin tokens on the API host and shares only the CSRF cookie', async () => {
        const cookies = await loadCookies('.workflow.example.com');
        const { res, calls } = recorder();
        cookies.setAccessCookie(res, 'access-token');
        cookies.setRefreshCookie(res, 'refresh-token');
        cookies.setCsrfCookie(res, 'csrf-token');
        expect(calls.filter((c) => c.kind === 'set')).toEqual([
            { kind: 'set', name: 'access', domain: undefined, path: '/' },
            { kind: 'set', name: 'refresh', domain: undefined, path: REFRESH_PATH },
            { kind: 'set', name: 'csrf', domain: '.workflow.example.com', path: '/' },
        ]);
    });

    it('removes domain-wide signin cookies left by older versions', async () => {
        const cookies = await loadCookies('.workflow.example.com');
        const { res, calls } = recorder();
        cookies.setAccessCookie(res, 'access-token');
        cookies.setRefreshCookie(res, 'refresh-token');
        cookies.clearAuthCookies(res);
        expect(calls.filter((c) => c.kind === 'clear')).toEqual([
            { kind: 'clear', name: 'access', domain: '.workflow.example.com', path: '/' },
            { kind: 'clear', name: 'refresh', domain: '.workflow.example.com', path: REFRESH_PATH },
            { kind: 'clear', name: 'access', domain: '.workflow.example.com', path: '/' },
            { kind: 'clear', name: 'refresh', domain: '.workflow.example.com', path: REFRESH_PATH },
            { kind: 'clear', name: 'access', domain: undefined, path: '/' },
            { kind: 'clear', name: 'refresh', domain: undefined, path: REFRESH_PATH },
            { kind: 'clear', name: 'csrf', domain: '.workflow.example.com', path: '/' },
        ]);
    });

    it('uses no domain at all for local development', async () => {
        const cookies = await loadCookies('');
        const { res, calls } = recorder();
        cookies.setAccessCookie(res, 'access-token');
        cookies.setRefreshCookie(res, 'refresh-token');
        cookies.setCsrfCookie(res, 'csrf-token');
        cookies.clearAuthCookies(res);
        expect(calls.every((c) => c.domain === undefined)).toBe(true);
        expect(calls.filter((c) => c.kind === 'clear').map((c) => c.name)).toEqual(['access', 'refresh', 'csrf']);
    });
});
