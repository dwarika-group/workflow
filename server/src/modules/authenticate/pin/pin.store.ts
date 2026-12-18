import { redisRecord } from 'config/redisRecord.config';
import crypto from 'crypto';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';
import type { PinAction } from './pin.validation';

const PROOF_TTL_SECONDS = 5 * 60;
const ATTEMPT_WINDOW_SECONDS = 5 * 60;
const MAX_ATTEMPTS = 3;

const deviceKey = (device: string): string => crypto.createHash('sha256').update(device).digest('hex');
export const otpScope = (employeeId: string, device: string, action: PinAction): string =>
    `pin:${employeeId}:${deviceKey(device)}:${action.toLowerCase()}`;
export const otpLimitScope = (employeeId: string): string => `pin:${employeeId}`;

const proofKey = (employeeId: string, device: string, action: PinAction, proof: string): string =>
    `v1:authenticate:pin:proof:${employeeId}:${deviceKey(device)}:${action.toLowerCase()}:${crypto.createHash('sha256').update(proof).digest('hex')}`;
const PIN_ATTEMPTS_KEY = (employeeId: string) => `v1:authenticate:pin:attempts:${employeeId}`;

export const issueProof = async (employeeId: string, device: string, action: PinAction, lockedAt: string | null) => {
    const proof = crypto.randomBytes(32).toString('base64url');
    await redisRecord.set(proofKey(employeeId, device, action, proof), { locked_at: lockedAt }, PROOF_TTL_SECONDS);
    return { verification: proof, expires_at: Math.floor(Date.now() / 1000) + PROOF_TTL_SECONDS };
};

export const consumeProof = async (
    employeeId: string,
    device: string,
    action: PinAction,
    proof: string,
): Promise<string | null> => {
    const stored = await redisRecord.getdel(proofKey(employeeId, device, action, proof));
    if (!stored) throw err('PIN verification has expired.', 422, { expired: true });
    const { locked_at: lockedAt } = JSON.parse(stored) as { locked_at?: string | null };
    if (lockedAt !== null && typeof lockedAt !== 'string')
        throw err('PIN verification has expired.', 422, { expired: true });
    return lockedAt;
};

const RESERVE_ATTEMPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('TTL', KEYS[1])}`;

export const reservePinAttempt = async (employeeId: string): Promise<{ lastAttempt: boolean; releaseAt: number }> => {
    const [count, ttl] = (await redis.eval(
        RESERVE_ATTEMPT,
        1,
        PIN_ATTEMPTS_KEY(employeeId),
        ATTEMPT_WINDOW_SECONDS,
    )) as [number, number];
    const releaseAt = Math.floor(Date.now() / 1000) + Math.max(ttl, 1);
    if (count > MAX_ATTEMPTS) throw pinAttemptsError(releaseAt);
    return { lastAttempt: count === MAX_ATTEMPTS, releaseAt };
};

export const pinAttemptsError = (releaseAt: number) => err('Too many incorrect PINs.', 429, { releaseAt });

export const clearPinAttempts = (employeeId: string) => redis.del(PIN_ATTEMPTS_KEY(employeeId));
