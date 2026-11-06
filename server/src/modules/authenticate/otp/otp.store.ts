import crypto from 'crypto';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';

const OTP_TTL_SECONDS = 5 * 60;
const ATTEMPTS_TTL_SECONDS = 5 * 60;
const OTP_LENGTH = 4;
const MAX_ATTEMPTS = 3;

const GEN_WINDOW_SECONDS = 5 * 60;
const MAX_GEN = 3;
const REQUEST_COOLDOWN_SECONDS = 30;

const otpKey = (phone: string) => `otp:code:${phone}`;
const attemptsKey = (phone: string) => `otp:verify:count:${phone}`;
const quotaKey = (phone: string) => `otp:verify:block:${phone}`;
const genCountKey = (phone: string) => `otp:request:count:${phone}`;
const genQuotaKey = (phone: string) => `otp:request:block:${phone}`;
const requestLockKey = (phone: string) => `otp:request:lock:${phone}`;

export const generate = (): string =>
    crypto
        .randomInt(0, 10 ** OTP_LENGTH)
        .toString()
        .padStart(OTP_LENGTH, '0');

export const store = async (phone: string, otp: string): Promise<number> => {
    await redis.set(otpKey(phone), otp, 'EX', OTP_TTL_SECONDS);
    return Math.floor(Date.now() / 1000) + OTP_TTL_SECONDS;
};

export const verify = async (phone: string, input: string): Promise<void> => {
    const code = await redis.get(otpKey(phone));

    if (!code) {
        throw err('Your OTP code has expired.', 401, { expired: true });
    }

    if (code !== input) {
        const attempts = await redis.incr(attemptsKey(phone));
        await redis.expire(attemptsKey(phone), ATTEMPTS_TTL_SECONDS);

        if (attempts >= MAX_ATTEMPTS) {
            await redis.del(otpKey(phone), attemptsKey(phone), requestLockKey(phone));
            const releaseAt = Math.floor(Date.now() / 1000) + OTP_TTL_SECONDS;
            await redis.set(quotaKey(phone), String(releaseAt), 'EX', OTP_TTL_SECONDS);
            throw err('Too many incorrect attempts made.', 429, { releaseAt });
        }

        throw err('Incorrect OTP, try again.', 401);
    }

    await redis.del(otpKey(phone), requestLockKey(phone));
};

export const claimRequest = async (phone: string): Promise<{ claimed: boolean; expiresAt: number }> => {
    const expiresAt = Math.floor(Date.now() / 1000) + OTP_TTL_SECONDS;
    const claimed = await redis.set(requestLockKey(phone), String(expiresAt), 'EX', REQUEST_COOLDOWN_SECONDS, 'NX');
    if (claimed) return { claimed: true, expiresAt };
    const held = parseInt((await redis.get(requestLockKey(phone))) ?? '', 10);
    return Number.isNaN(held) ? claimRequest(phone) : { claimed: false, expiresAt: held };
};

export const releaseRequest = async (phone: string): Promise<void> => {
    await redis.del(requestLockKey(phone));
};

export const checkQuota = async (phone: string): Promise<number | null> => {
    const raw = await redis.get(quotaKey(phone));
    if (!raw) return null;
    const releaseAt = parseInt(raw, 10);
    if (releaseAt <= Math.floor(Date.now() / 1000)) {
        await redis.del(quotaKey(phone));
        return null;
    }
    return releaseAt;
};

export const trackGenRequest = async (phone: string): Promise<number | null> => {
    const raw = await redis.get(genQuotaKey(phone));
    if (raw) {
        const releaseAt = parseInt(raw, 10);
        if (releaseAt > Math.floor(Date.now() / 1000)) return releaseAt;
        await redis.del(genQuotaKey(phone));
    }

    const count = await redis.incr(genCountKey(phone));
    await redis.expire(genCountKey(phone), GEN_WINDOW_SECONDS);

    if (count > MAX_GEN) {
        await redis.del(genCountKey(phone));
        const releaseAt = Math.floor(Date.now() / 1000) + GEN_WINDOW_SECONDS;
        await redis.set(genQuotaKey(phone), String(releaseAt), 'EX', GEN_WINDOW_SECONDS);
        return releaseAt;
    }

    return null;
};
