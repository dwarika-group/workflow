import crypto from 'crypto';

const COST = 32_768;
const BLOCK_SIZE = 8;
const PARALLELISM = 1;
const KEY_LENGTH = 32;

const derive = (pin: string, salt: Buffer): Promise<Buffer> =>
    new Promise((resolve, reject) => {
        crypto.scrypt(
            pin,
            salt,
            KEY_LENGTH,
            { N: COST, r: BLOCK_SIZE, p: PARALLELISM, maxmem: 64 * 1024 * 1024 },
            (error, key) => {
                if (error) reject(error);
                else resolve(key);
            },
        );
    });

export const hashPin = async (pin: string): Promise<string> => {
    const salt = crypto.randomBytes(16);
    const key = await derive(pin, salt);
    return `scrypt$${COST}$${BLOCK_SIZE}$${PARALLELISM}$${salt.toString('hex')}$${key.toString('hex')}`;
};

export const matchesPin = async (pin: string, hash: string): Promise<boolean> => {
    const match = /^scrypt\$32768\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{64})$/.exec(hash);
    if (!match) return false;
    const key = await derive(pin, Buffer.from(match[1]!, 'hex'));
    return crypto.timingSafeEqual(key, Buffer.from(match[2]!, 'hex'));
};
