import crypto from 'crypto';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';

const OTP_TTL = 300;
export const formatOtpMessage = (purpose: string, code: string) =>
    `${purpose}: OTP is ${code}, valid for ${OTP_TTL / 60} minutes — do not share it with anyone.`;
const MAX_ATTEMPTS = 3;
const MAX_REQUESTS = 3;

export const LOGIN_OTP_SCOPE = (phone: string) => `login:${phone}`;

const otpKeys = (scope: string, limitScope: string) => [
    `v1:authenticate:otp:item:${scope}`,
    `v1:authenticate:otp:attempts:${limitScope}`,
    `v1:authenticate:otp:block:${limitScope}`,
    `v1:authenticate:otp:requests:${limitScope}`,
    `v1:authenticate:otp:recent:${scope}`,
];

// Check the budget and replace the active code and its metadata in one operation.
const ISSUE = `
local blocked = redis.call('GET', KEYS[3])
if blocked then return {0, tonumber(blocked)} end
local count = tonumber(redis.call('GET', KEYS[4]) or '0')
local window = tonumber(ARGV[1])
if count > 0 then
    local ttl = redis.call('TTL', KEYS[4])
    if ttl > window or ttl == -1 then redis.call('EXPIRE', KEYS[4], window) end
end
if count >= tonumber(ARGV[2]) then return {1, redis.call('EXPIRETIME', KEYS[4])} end
if count == 0 then redis.call('SET', KEYS[4], 1, 'EX', window)
else redis.call('INCR', KEYS[4]) end
local candidate = tonumber(ARGV[3])
local code = string.format('%04d', candidate)
while redis.call('SISMEMBER', KEYS[5], code) == 1 or redis.call('HGET', KEYS[1], 'code') == code do
    candidate = (candidate + 1) % 10000
    code = string.format('%04d', candidate)
end
redis.call('SADD', KEYS[5], code)
redis.call('EXPIRE', KEYS[5], window)
redis.call('DEL', KEYS[1])
redis.call('HSET', KEYS[1], 'code', code, 'version', ARGV[4])
redis.call('EXPIRE', KEYS[1], window)
return {2, code}`;

const VERIFY = `
local blocked = redis.call('GET', KEYS[3])
if blocked then return {0, tonumber(blocked)} end
local stored = redis.call('HMGET', KEYS[1], 'code', 'version')
local code = stored[1]
if not code then return {1} end
if code ~= ARGV[1] then
    local attempts = redis.call('INCR', KEYS[2])
    if attempts == 1 then redis.call('EXPIRE', KEYS[2], ARGV[3]) end
    if attempts < tonumber(ARGV[4]) then return {2} end
    local releaseAt = tonumber(ARGV[2]) + tonumber(ARGV[3])
    redis.call('SET', KEYS[3], releaseAt, 'EX', ARGV[3])
    redis.call('DEL', KEYS[1], KEYS[2])
    return {0, releaseAt}
end
redis.call('DEL', KEYS[1], KEYS[2])
return {3, stored[2] or 'null'}`;

const attemptsError = (releaseAt: number) => err('Too many incorrect OTPs.', 429, { releaseAt });

export async function issueCode(scope: string, version: string | null = null, limitScope: string = scope) {
    const now = Math.floor(Date.now() / 1000);
    const code = crypto.randomInt(10_000);
    const keys = otpKeys(scope, limitScope);
    const [status, value] = (await redis.eval(
        ISSUE,
        keys.length,
        ...keys,
        OTP_TTL,
        MAX_REQUESTS,
        code,
        JSON.stringify(version),
    )) as [number, string | number];
    if (status === 0) throw attemptsError(Number(value));
    if (status === 1) throw err('Too many OTP requests.', 429, { releaseAt: Number(value) });
    return { code: String(value), expiresAt: now + OTP_TTL };
}

export async function verify(scope: string, input: string, limitScope: string = scope): Promise<string | null> {
    const keys = otpKeys(scope, limitScope);
    const [status, value] = (await redis.eval(
        VERIFY,
        keys.length,
        ...keys,
        input,
        Math.floor(Date.now() / 1000),
        OTP_TTL,
        MAX_ATTEMPTS,
    )) as [number, string | number | undefined];
    if (status === 0) throw attemptsError(Number(value));
    if (status === 1) throw err('Your OTP code has expired.', 401, { expired: true });
    if (status === 2) throw err('Incorrect OTP, try again.', 401);
    return JSON.parse(String(value)) as string | null;
}
