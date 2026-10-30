import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { redis, jitter, dropByPattern } from 'config/cache.config';
import type { AuthUser, JwtPayload, Permission } from './types.util';

const ACCESS_TTL = process.env.JWT_ACCESS_TTL || '15m';
const REFRESH_TTL = process.env.JWT_REFRESH_TTL || '12h';

export function parseTtlSeconds(ttl: string): number {
    const n = parseInt(ttl, 10);
    if (ttl.endsWith('d')) return n * 86400;
    if (ttl.endsWith('h')) return n * 3600;
    if (ttl.endsWith('m')) return n * 60;
    return n;
}

const ACCESS_TTL_SECONDS = parseTtlSeconds(ACCESS_TTL);
const REFRESH_TTL_SECONDS = parseTtlSeconds(REFRESH_TTL);

const JWT_ERRORS: Record<string, string> = {
    TokenExpiredError: 'Your access token has expired.',
    JsonWebTokenError: 'This token is invalid.',
};

const encode = (payload: object, secret: string, expiresIn: string): string =>
    jwt.sign(payload, secret, { expiresIn } as jwt.SignOptions);

const decode = (token: string): JwtPayload | null => jwt.decode(token) as JwtPayload | null;

export const generateTokens = async (
    device: string,
    user: Pick<AuthUser, 'id'>,
): Promise<{ access_token: string; refresh_token: string }> => {
    const access_token = encode(
        { id: user.id, device, type: 'access' },
        process.env.JWT_ACCESS_SECRET as string,
        ACCESS_TTL,
    );
    const refresh_token = encode(
        { id: user.id, device, type: 'refresh' },
        process.env.JWT_REFRESH_SECRET as string,
        REFRESH_TTL,
    );

    await redis.set(`refresh:${user.id}:${device}`, refresh_token, 'EX', REFRESH_TTL_SECONDS);

    return { access_token, refresh_token };
};

export const rotateAccessToken = (device: string, user: Pick<AuthUser, 'id'>): string => {
    return encode({ id: user.id, device, type: 'access' }, process.env.JWT_ACCESS_SECRET as string, ACCESS_TTL);
};

export const cookieValues = (header: string | undefined, name: string): string[] =>
    (header ?? '')
        .split(';')
        .map((part) => part.trim())
        .filter((part) => part.startsWith(`${name}=`))
        .map((part) => part.slice(name.length + 1))
        .filter(Boolean);

export const verifyFirst = async (
    tokens: string[],
    verifyFn: (token: string) => Promise<JwtPayload>,
): Promise<{ token: string; decoded: JwtPayload }> => {
    let failure: unknown = Object.assign(new Error('Authentication is required here.'), { code: 401 });
    for (const token of tokens) {
        try {
            return { token, decoded: await verifyFn(token) };
        } catch (e) {
            failure = e;
        }
    }
    throw failure;
};

export const verifyAccess = async (token: string): Promise<JwtPayload> => {
    let decoded: JwtPayload;
    try {
        decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET as string) as JwtPayload;
    } catch (e) {
        const error = e as Error & { code?: number };
        error.message = JWT_ERRORS[error.name] || error.message;
        error.code = 401;
        throw error;
    }

    if (decoded.type !== 'access') {
        throw Object.assign(new Error('This token is invalid.'), { code: 401 });
    }

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const blacklisted = await redis.get(`blacklist:${hash}`);
    if (blacklisted) {
        throw Object.assign(new Error('Token has been revoked.'), { code: 401 });
    }

    return decoded;
};

export const verifyRefresh = async (token: string): Promise<JwtPayload> => {
    let decoded: JwtPayload;
    try {
        decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET as string) as JwtPayload;
    } catch (e) {
        const error = e as Error & { code?: number };
        error.message = JWT_ERRORS[error.name] || error.message;
        error.code = 401;
        throw error;
    }

    if (decoded.type !== 'refresh') {
        throw Object.assign(new Error('This token is invalid.'), { code: 401 });
    }

    const stored = await redis.get(`refresh:${decoded.id}:${decoded.device}`);
    if (!stored || stored !== token) {
        throw Object.assign(new Error('Refresh token has been revoked.'), { code: 401 });
    }

    return decoded;
};

export const blacklistAccessToken = async (token: string): Promise<void> => {
    const decoded = decode(token);
    if (!decoded || !decoded.exp) return;

    const remaining = decoded.exp - Math.floor(Date.now() / 1000);
    if (remaining <= 0) return;

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await redis.set(`blacklist:${hash}`, '1', 'EX', remaining);
};

export const revokeRefreshToken = async (userId: string, device: string): Promise<void> => {
    await redis.del(`refresh:${userId}:${device}`);
};

export const revokeAllRefreshTokens = async (userId: string): Promise<void> => {
    await dropByPattern(`refresh:${userId}:*`);
};

const PERMS_CACHE_TTL = 24 * 60 * 60;

export const cachePermissions = async (userId: string, permissions: Permission[]): Promise<void> => {
    await redis.set(`perms:${userId}`, JSON.stringify(permissions), 'EX', jitter(PERMS_CACHE_TTL));
};

export const getCachedPermissions = async (userId: string): Promise<Permission[] | null> => {
    const raw = await redis.get(`perms:${userId}`);
    return raw ? JSON.parse(raw) : null;
};

export const invalidatePermissions = async (userId: string): Promise<void> => {
    await redis.del(`perms:${userId}`);
};

export const cacheUser = async (userId: string, data: AuthUser): Promise<void> => {
    await redis.set(`user:${userId}`, JSON.stringify(data), 'EX', jitter(ACCESS_TTL_SECONDS));
};

export const getCachedUser = async (userId: string): Promise<AuthUser | null> => {
    const raw = await redis.get(`user:${userId}`);
    return raw ? JSON.parse(raw) : null;
};

export const invalidateUser = async (userId: string): Promise<void> => {
    await redis.del(`user:${userId}`);
};
