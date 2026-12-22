import type { CookieOptions } from 'express';
import { APP_HTTPS, clientDomain } from 'config/env.config';

const domain = clientDomain();

export const COOKIE_DOMAIN: CookieOptions = domain ? { domain: `.${domain}` } : {};

export const COOKIE_SECURE: CookieOptions = {
    httpOnly: true,
    secure: APP_HTTPS,
    sameSite: APP_HTTPS ? 'strict' : 'lax',
};

export const COOKIE_OPEN: CookieOptions = {
    httpOnly: false,
    secure: APP_HTTPS,
    sameSite: APP_HTTPS ? 'strict' : 'lax',
    ...COOKIE_DOMAIN,
};

export const REFRESH_COOKIE_PATH = '/api/v1/authenticate/token/refresh';

export const OTP_KEYS = (scope: string, limitScope: string): string[] => [
    `v1:authenticate:otp:item:${scope}`,
    `v1:authenticate:otp:attempts:${limitScope}`,
    `v1:authenticate:otp:block:${limitScope}`,
    `v1:authenticate:otp:requests:${limitScope}`,
    `v1:authenticate:otp:recent:${scope}`,
];
export const PIN_PROOF_KEY = (employeeId: string, deviceHash: string, action: string, proofHash: string): string =>
    `v1:authenticate:pin:proof:${employeeId}:${deviceHash}:${action}:${proofHash}`;
export const PIN_ATTEMPTS_KEY = (employeeId: string): string => `v1:authenticate:pin:attempts:${employeeId}`;
export const REFRESH_TOKEN_KEY = (userId: string, sessionId: string): string =>
    `v1:authenticate:token:refresh:${userId}:${sessionId}`;
export const REFRESH_TOKENS_PATTERN = (userId: string): string => `v1:authenticate:token:refresh:${userId}:*`;
export const BLACKLISTED_TOKEN_KEY = (hash: string): string => `v1:authenticate:token:blacklist:${hash}`;
export const PERMISSIONS_KEY = (userId: string): string => `v1:authenticate:permissions:item:${userId}`;
export const USER_KEY = (userId: string): string => `v1:authenticate:user:item:${userId}`;
