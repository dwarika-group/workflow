import crypto from 'crypto';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';
import { DEVICE_PAIR_CODE_TTL, DEVICE_PAIR_KEY, DEVICE_PAIR_KEY_TTL } from './devices.constants';

interface StoredPairingCode {
    hash: string;
    expires_at: number;
}

export interface PairingCode {
    code: string;
    expires_at: number;
}

const CONSUME = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;

const hashCode = (code: string): Buffer => crypto.createHash('sha256').update(code).digest();

const invalidCode = () => err('Pairing code is invalid.', 401);

const readStored = (raw: string): StoredPairingCode | null => {
    try {
        const stored = JSON.parse(raw) as Partial<StoredPairingCode>;
        return typeof stored.hash === 'string' && typeof stored.expires_at === 'number'
            ? (stored as StoredPairingCode)
            : null;
    } catch {
        return null;
    }
};

export const issuePairingCode = async (deviceId: string): Promise<PairingCode> => {
    const code = crypto.randomBytes(32).toString('hex');
    const expires_at = Math.floor(Date.now() / 1000) + DEVICE_PAIR_CODE_TTL;
    const stored: StoredPairingCode = { hash: hashCode(code).toString('hex'), expires_at };
    await redis.set(DEVICE_PAIR_KEY(deviceId), JSON.stringify(stored), 'EX', DEVICE_PAIR_KEY_TTL);
    return { code, expires_at };
};

export const consumePairingCode = async (deviceId: string, code: string): Promise<void> => {
    const key = DEVICE_PAIR_KEY(deviceId);
    const raw = await redis.get(key);
    const stored = raw ? readStored(raw) : null;
    if (!raw || !stored) throw invalidCode();

    const expected = Buffer.from(stored.hash, 'hex');
    const given = hashCode(code);
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) throw invalidCode();
    if (stored.expires_at <= Math.floor(Date.now() / 1000)) {
        throw err('Pairing code has expired.', 401, { data: { expired: true } });
    }
    if (!(await redis.eval(CONSUME, 1, key, raw))) throw invalidCode();
};
