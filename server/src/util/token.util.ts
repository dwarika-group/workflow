import { redisRecord } from 'config/redisRecord.config';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { redis, jitter, dropByPattern } from 'config/cache.config';
import type { AuthUser, JwtPayload, Permission } from './types.util';

const TTL_UNIT_SECONDS: Record<string, number> = {
    s: 1,
    sec: 1,
    second: 1,
    m: 60,
    min: 60,
    minute: 60,
    h: 3600,
    hr: 3600,
    hour: 3600,
    d: 86400,
    day: 86400,
    w: 604800,
    week: 604800,
    y: 31557600,
    yr: 31557600,
    year: 31557600,
};

export function parseTtlSeconds(ttl: string): number {
    const [, amount, suffix = 's'] = /^(\d+(?:\.\d+)?)\s*([a-z]+)?$/.exec(ttl.trim().toLowerCase()) ?? [];
    const unit = suffix.length > 1 ? suffix.replace(/s$/, '') : suffix;
    const seconds = Math.floor(Number(amount) * (TTL_UNIT_SECONDS[unit] ?? NaN));
    if (!Number.isSafeInteger(seconds) || seconds <= 0) throw new Error('Invalid JWT lifetime.');
    return seconds;
}

export const ACCESS_TTL_SECONDS = parseTtlSeconds(process.env.JWT_ACCESS_TTL || '15m');
export const REFRESH_TTL_SECONDS = parseTtlSeconds(process.env.JWT_REFRESH_TTL || '12h');

const JWT_ERRORS: Record<string, string> = {
    TokenExpiredError: 'Your access token has expired.',
    JsonWebTokenError: 'This token is invalid.',
};

export const REFRESH_TOKEN_KEY = (userId: string, device: string) =>
    `v1:authenticate:token:refresh:${userId}:${device}`;
export const REFRESH_TOKENS_PATTERN = (userId: string) => `v1:authenticate:token:refresh:${userId}:*`;
export const BLACKLISTED_TOKEN_KEY = (hash: string) => `v1:authenticate:token:blacklist:${hash}`;
export const PERMISSIONS_KEY = (userId: string) => `v1:authenticate:permissions:item:${userId}`;
export const USER_KEY = (userId: string) => `v1:authenticate:user:item:${userId}`;

const encode = (payload: object, secret: string, expiresIn: number): string => jwt.sign(payload, secret, { expiresIn });

const decode = (token: string): JwtPayload | null => jwt.decode(token) as JwtPayload | null;

export const generateTokens = async (
    device: string,
    user: Pick<AuthUser, 'id'>,
): Promise<{ access_token: string; refresh_token: string }> => {
    const session = {
        session_id: crypto.randomUUID(),
        session_expires_at: Math.floor(Date.now() / 1000) + REFRESH_TTL_SECONDS,
    };
    const access_token = encode(
        { id: user.id, device, type: 'access', ...session },
        process.env.JWT_ACCESS_SECRET as string,
        ACCESS_TTL_SECONDS,
    );
    const refresh_token = encode(
        { id: user.id, device, type: 'refresh', ...session },
        process.env.JWT_REFRESH_SECRET as string,
        REFRESH_TTL_SECONDS,
    );

    await redis.set(REFRESH_TOKEN_KEY(user.id, device), refresh_token, 'EX', REFRESH_TTL_SECONDS);

    return { access_token, refresh_token };
};

export const rotateAccessToken = (device: string, user: Pick<AuthUser, 'id'>, refresh?: JwtPayload): string =>
    encode(
        {
            id: user.id,
            device,
            type: 'access',
            session_id: refresh?.session_id ?? (refresh?.iat === undefined ? undefined : String(refresh.iat)),
            session_expires_at: refresh?.session_expires_at ?? refresh?.exp,
        },
        process.env.JWT_ACCESS_SECRET as string,
        ACCESS_TTL_SECONDS,
    );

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
            if ((e as { code?: number }).code !== 401) throw e;
            failure = e;
        }
    }
    throw failure;
};

const decodeToken = (token: string, secret: string, type: 'access' | 'refresh'): JwtPayload => {
    let decoded: JwtPayload;
    try {
        decoded = jwt.verify(token, secret) as JwtPayload;
    } catch (e) {
        const error = e as Error & { code?: number };
        error.message = JWT_ERRORS[error.name] || error.message;
        error.code = 401;
        throw error;
    }

    if (decoded.type !== type) {
        throw Object.assign(new Error('This token is invalid.'), { code: 401 });
    }

    return decoded;
};

export const verifyAccess = async (token: string): Promise<JwtPayload> => {
    const decoded = decodeToken(token, process.env.JWT_ACCESS_SECRET as string, 'access');

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const blacklisted = await redis.get(BLACKLISTED_TOKEN_KEY(hash));
    if (blacklisted) {
        throw Object.assign(new Error('Token has been revoked.'), { code: 401 });
    }

    return decoded;
};

export const verifyRefresh = async (token: string): Promise<JwtPayload> => {
    const decoded = decodeToken(token, process.env.JWT_REFRESH_SECRET as string, 'refresh');

    const stored = await redis.get(REFRESH_TOKEN_KEY(decoded.id, decoded.device));
    if (!stored || stored !== token) {
        throw Object.assign(new Error('Refresh token has been revoked.'), { code: 401 });
    }

    return decoded;
};

export const isCurrentSession = async (access: JwtPayload): Promise<boolean> => {
    const stored = await redis.get(REFRESH_TOKEN_KEY(access.id, access.device));
    const refresh = stored ? decode(stored) : null;
    if (!refresh?.exp || refresh.exp <= Date.now() / 1000) return false;
    const session = refresh.session_id ?? String(refresh.iat);
    return access.session_id ? access.session_id === session : !refresh.session_id;
};

export const blacklistAccessToken = async (token: string): Promise<void> => {
    const decoded = decode(token);
    if (!decoded || !decoded.exp) return;

    const remaining = decoded.exp - Math.floor(Date.now() / 1000);
    if (remaining <= 0) return;

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await redis.set(BLACKLISTED_TOKEN_KEY(hash), '1', 'EX', remaining);
};

export const revokeRefreshToken = async (userId: string, device: string): Promise<void> => {
    await redis.del(REFRESH_TOKEN_KEY(userId, device));
};

export const revokeAllRefreshTokens = async (userId: string): Promise<void> => {
    await dropByPattern(REFRESH_TOKENS_PATTERN(userId));
};

const PERMS_CACHE_TTL = 24 * 60 * 60;

export const cachePermissions = async (userId: string, permissions: Permission[]): Promise<void> => {
    await redisRecord.set(PERMISSIONS_KEY(userId), permissions, jitter(PERMS_CACHE_TTL));
};

export const getCachedPermissions = async (userId: string): Promise<Permission[] | null> => {
    const raw = await redisRecord.get(PERMISSIONS_KEY(userId));
    return raw ? JSON.parse(raw) : null;
};

export const invalidatePermissions = async (userId: string): Promise<void> => {
    await redis.del(PERMISSIONS_KEY(userId));
};

export const cacheUser = async (userId: string, data: AuthUser): Promise<void> => {
    await redisRecord.set(USER_KEY(userId), data, jitter(ACCESS_TTL_SECONDS));
};

export const getCachedUser = async (userId: string): Promise<AuthUser | null> => {
    const raw = await redisRecord.get(USER_KEY(userId));
    return raw ? JSON.parse(raw) : null;
};

export const invalidateUser = async (userId: string): Promise<void> => {
    await redis.del(USER_KEY(userId));
};
