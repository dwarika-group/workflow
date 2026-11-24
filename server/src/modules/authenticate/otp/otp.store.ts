import crypto from 'crypto';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';

const OTP_TTL = 300;
export const formatOtpMessage = (purpose: 'Signin' | 'Reset', code: string) =>
    `${purpose}: OTP is ${code}, valid for ${OTP_TTL / 60} minutes - do not share it with anyone.`;
const MAX_ATTEMPTS = 3;
const MAX_REQUESTS = 3;

const otpKeys = (scope: string) => [
    `otp:code:${scope}`,
    `otp:version:${scope}`,
    `otp:verify:count:${scope}`,
    `otp:verify:block:${scope}`,
    `otp:request:count:${scope}`,
    `otp:recent:${scope}`,
];

// Check the budget and replace the active code and its metadata in one operation.
const ISSUE = `
local blocked = redis.call('GET', KEYS[4])
if blocked then return {0, tonumber(blocked)} end
local count = tonumber(redis.call('GET', KEYS[5]) or '0')
if count >= tonumber(ARGV[4]) then return {1, redis.call('EXPIRETIME', KEYS[5])} end
if count == 0 then redis.call('SET', KEYS[5], 1, 'EX', ARGV[3])
else redis.call('INCR', KEYS[5]) end
local candidate = tonumber(ARGV[5])
local code = string.format('%04d', candidate)
while redis.call('SISMEMBER', KEYS[6], code) == 1 or redis.call('GET', KEYS[1]) == code do
    candidate = (candidate + 1) % 10000
    code = string.format('%04d', candidate)
end
redis.call('SADD', KEYS[6], code)
redis.call('EXPIRE', KEYS[6], ARGV[2])
redis.call('SET', KEYS[1], code, 'EX', ARGV[2])
redis.call('SET', KEYS[2], ARGV[6], 'EX', ARGV[2])
return {2, code}`;

const VERIFY = `
local blocked = redis.call('GET', KEYS[4])
if blocked then return {0, tonumber(blocked)} end
local code = redis.call('GET', KEYS[1])
if not code then return {1} end
if code ~= ARGV[1] then
    local attempts = redis.call('INCR', KEYS[3])
    if attempts == 1 then redis.call('EXPIRE', KEYS[3], ARGV[3]) end
    if attempts < tonumber(ARGV[4]) then return {2} end
    local releaseAt = tonumber(ARGV[2]) + tonumber(ARGV[3])
    redis.call('SET', KEYS[4], releaseAt, 'EX', ARGV[3])
    redis.call('DEL', KEYS[1], KEYS[2], KEYS[3])
    return {0, releaseAt}
end
local version = redis.call('GET', KEYS[2]) or 'null'
redis.call('DEL', KEYS[1], KEYS[2], KEYS[3])
return {3, version}`;

const attemptsError = (releaseAt: number) => err('You have entered too many incorrect OTPs.', 429, { releaseAt });

export async function issueCode(scope: string, version: string | null = null, sessionExpiresAt?: number) {
    const now = Math.floor(Date.now() / 1000);
    const window = sessionExpiresAt === undefined ? OTP_TTL : sessionExpiresAt - now;
    if (window <= 0) throw err('Your session has expired. Sign in again.', 403);
    const code = crypto.randomInt(10_000);
    const keys = otpKeys(scope);
    const [status, value] = (await redis.eval(
        ISSUE,
        keys.length,
        ...keys,
        now,
        OTP_TTL,
        window,
        MAX_REQUESTS,
        code,
        JSON.stringify(version),
    )) as [number, string | number];
    if (status === 0) throw attemptsError(Number(value));
    if (status === 1)
        throw err('You have requested too many OTPs recently.', 429, {
            releaseAt: Number(value),
            sessionLimit: sessionExpiresAt !== undefined,
        });
    return { code: String(value), expiresAt: now + OTP_TTL };
}

export async function verify(scope: string, input: string): Promise<string | null> {
    const keys = otpKeys(scope);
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
