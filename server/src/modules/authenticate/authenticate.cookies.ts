import type { Response } from 'express';
import { parseTtlSeconds } from 'util/token.util';
import { COOKIE_DOMAIN, COOKIE_SECURE, COOKIE_OPEN, REFRESH_COOKIE_PATH } from './authenticate.constants';

const REVOKE_COOKIE_PATH = '/api/v1/authenticate/token/revoke';
const PREVIOUS_REFRESH_COOKIE_PATH = '/api/v1/authenticate/token';
const REFRESH_COOKIE_PATHS = [REFRESH_COOKIE_PATH, REVOKE_COOKIE_PATH];

const clearDomainWideCookie = (res: Response, name: string, path: string): void => {
    if (COOKIE_DOMAIN.domain) res.clearCookie(name, { ...COOKIE_DOMAIN, path });
};

const parentDomains = (host: string): string[] => {
    if (!host || /^[\d.]+$/.test(host) || host.includes(':')) return [];
    const labels = host.split('.');
    return labels.slice(1, -1).map((_, i) => labels.slice(i + 1).join('.'));
};

export const clearForeignAuthCookie = (res: Response, host: string, name: 'access' | 'refresh'): void => {
    const paths = name === 'refresh' ? [...REFRESH_COOKIE_PATHS, PREVIOUS_REFRESH_COOKIE_PATH] : ['/'];
    parentDomains(host).forEach((domain) => paths.forEach((path) => res.clearCookie(name, { domain, path })));
};

export const setAccessCookie = (res: Response, token: string): void => {
    clearDomainWideCookie(res, 'access', '/');
    res.cookie('access', token, {
        ...COOKIE_SECURE,
        path: '/',
        maxAge: parseTtlSeconds(process.env.JWT_ACCESS_TTL || '15m') * 1000,
    });
};

const clearPreviousRefreshCookie = (res: Response): void => {
    clearDomainWideCookie(res, 'refresh', PREVIOUS_REFRESH_COOKIE_PATH);
    res.clearCookie('refresh', { path: PREVIOUS_REFRESH_COOKIE_PATH });
};

export const setRefreshCookie = (res: Response, token: string, expiresAt?: number): void => {
    clearPreviousRefreshCookie(res);
    const maxAge =
        expiresAt === undefined
            ? parseTtlSeconds(process.env.JWT_REFRESH_TTL || '12h') * 1000
            : Math.max(0, expiresAt * 1000 - Date.now());
    for (const path of REFRESH_COOKIE_PATHS) {
        clearDomainWideCookie(res, 'refresh', path);
        res.cookie('refresh', token, { ...COOKIE_SECURE, path, maxAge });
    }
};

export const setCsrfCookie = (res: Response, token: string): void => {
    res.cookie('csrf', token, {
        ...COOKIE_OPEN,
        path: '/',
        maxAge: parseTtlSeconds(process.env.JWT_REFRESH_TTL || '12h') * 1000,
    });
};

export const clearAuthCookies = (res: Response): void => {
    clearDomainWideCookie(res, 'access', '/');
    res.clearCookie('access', { path: '/' });
    for (const path of REFRESH_COOKIE_PATHS) {
        clearDomainWideCookie(res, 'refresh', path);
        res.clearCookie('refresh', { path });
    }
    clearPreviousRefreshCookie(res);
    res.clearCookie('csrf', { ...COOKIE_DOMAIN, path: '/' });
};
