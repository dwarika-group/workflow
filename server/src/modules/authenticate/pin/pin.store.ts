import crypto from 'crypto';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';
import type { PinAction } from './pin.validation';

const PROOF_TTL_SECONDS = 5 * 60;
const ATTEMPT_WINDOW_SECONDS = 5 * 60;
const MAX_ATTEMPTS = 5;

const deviceKey = (device: string): string => crypto.createHash('sha256').update(device).digest('hex');
export const otpScope = (employeeId: string, device: string, action: PinAction): string =>
    `pin:${employeeId}:${deviceKey(device)}:${action}`;

export const rememberOtpVersion = (scope: string, version: string | null) =>
    redis.set(`pin:otp:version:${scope}`, JSON.stringify({ version }), 'EX', PROOF_TTL_SECONDS);

export const consumeOtpVersion = async (scope: string): Promise<string | null> => {
    const raw = await redis.getdel(`pin:otp:version:${scope}`);
    if (!raw) throw err('PIN verification has expired. Request a new OTP.', 422, { expired: true });
    return (JSON.parse(raw) as { version: string | null }).version;
};

const proofKey = (employeeId: string, device: string, action: PinAction, proof: string): string =>
    `pin:proof:${employeeId}:${deviceKey(device)}:${action}:${crypto.createHash('sha256').update(proof).digest('hex')}`;

export const issueProof = async (
    employeeId: string,
    device: string,
    action: PinAction,
    pinUpdatedAt: string | null,
) => {
    const proof = crypto.randomBytes(32).toString('base64url');
    await redis.set(
        proofKey(employeeId, device, action, proof),
        JSON.stringify({ pin_updated_at: pinUpdatedAt }),
        'EX',
        PROOF_TTL_SECONDS,
    );
    return { proof, expires_at: Math.floor(Date.now() / 1000) + PROOF_TTL_SECONDS };
};

export const consumeProof = async (
    employeeId: string,
    device: string,
    action: PinAction,
    proof: string,
): Promise<string | null> => {
    const stored = await redis.getdel(proofKey(employeeId, device, action, proof));
    if (!stored) throw err('PIN verification has expired. Request a new OTP.', 422, { expired: true });
    return (JSON.parse(stored) as { pin_updated_at: string | null }).pin_updated_at;
};

const RESERVE_ATTEMPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {count, redis.call('TTL', KEYS[1])}`;

export const reservePinAttempt = async (employeeId: string): Promise<void> => {
    const [count, ttl] = (await redis.eval(
        RESERVE_ATTEMPT,
        1,
        `pin:attempts:${employeeId}`,
        ATTEMPT_WINDOW_SECONDS,
    )) as [number, number];
    if (count > MAX_ATTEMPTS) {
        throw err('Too many incorrect PIN attempts. Try again later.', 429, {
            releaseAt: Math.floor(Date.now() / 1000) + Math.max(ttl, 1),
        });
    }
};

export const clearPinAttempts = (employeeId: string) => redis.del(`pin:attempts:${employeeId}`);
