import type { CookieOptions } from 'express';

const IS_HTTPS = process.env.APP_HTTPS === 'true';

export const COOKIE_DOMAIN: CookieOptions = process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {};

export const COOKIE_SECURE: CookieOptions = {
    httpOnly: true,
    secure: IS_HTTPS,
    sameSite: IS_HTTPS ? 'strict' : 'lax',
    ...COOKIE_DOMAIN,
};

export const COOKIE_OPEN: CookieOptions = {
    httpOnly: false,
    secure: IS_HTTPS,
    sameSite: IS_HTTPS ? 'strict' : 'lax',
    ...COOKIE_DOMAIN,
};

export const REFRESH_COOKIE_PATH = '/api/v1/authenticate/token/refresh';
