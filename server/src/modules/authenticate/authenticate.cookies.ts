import type { Response } from 'express';
import { parseTtlSeconds } from 'util/token.util';
import { COOKIE_DOMAIN, COOKIE_SECURE, COOKIE_OPEN, REFRESH_COOKIE_PATH } from './authenticate.constants';

const clearDomainWideCookie = (res: Response, name: string, path: string): void => {
    if (COOKIE_DOMAIN.domain) res.clearCookie(name, { ...COOKIE_DOMAIN, path });
};

const parentDomains = (host: string): string[] => {
    if (!host || /^[\d.]+$/.test(host) || host.includes(':')) return [];
    const labels = host.split('.');
    return labels.slice(1, -1).map((_, i) => labels.slice(i + 1).join('.'));
};

export const clearForeignAuthCookie = (res: Response, host: string, name: 'access' | 'refresh'): void => {
    const path = name === 'refresh' ? REFRESH_COOKIE_PATH : '/';
    parentDomains(host).forEach((domain) => res.clearCookie(name, { domain, path }));
};

export const setAccessCookie = (res: Response, token: string): void => {
    clearDomainWideCookie(res, 'access', '/');
    res.cookie('access', token, {
        ...COOKIE_SECURE,
        path: '/',
        maxAge: parseTtlSeconds(process.env.JWT_ACCESS_TTL || '15m') * 1000,
    });
};

export const setRefreshCookie = (res: Response, token: string): void => {
    clearDomainWideCookie(res, 'refresh', REFRESH_COOKIE_PATH);
    res.cookie('refresh', token, {
        ...COOKIE_SECURE,
        path: REFRESH_COOKIE_PATH,
        maxAge: parseTtlSeconds(process.env.JWT_REFRESH_TTL || '12h') * 1000,
    });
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
    clearDomainWideCookie(res, 'refresh', REFRESH_COOKIE_PATH);
    res.clearCookie('access', { path: '/' });
    res.clearCookie('refresh', { path: REFRESH_COOKIE_PATH });
    res.clearCookie('csrf', { ...COOKIE_DOMAIN, path: '/' });
};
