import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { redis, dropByPattern } from 'config/cache.config';
import type { AuthUser, JwtPayload, ModuleName, Permission } from './types.util';
import {
    BLACKLISTED_TOKEN_KEY,
    PERMISSIONS_KEY,
    REFRESH_TOKEN_KEY,
    REFRESH_TOKENS_PATTERN,
    USER_KEY,
} from 'modules/authenticate/authenticate.constants';
import { dropCached, readCached, storeCached } from './cacheBuild.util';
import { JWT_ACCESS_TTL, JWT_REFRESH_TTL, jwtAccessSecret, jwtRefreshSecret } from 'config/env.config';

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

export const ACCESS_TTL_SECONDS = parseTtlSeconds(JWT_ACCESS_TTL);
export const REFRESH_TTL_SECONDS = parseTtlSeconds(JWT_REFRESH_TTL);

const JWT_ERRORS: Record<string, string> = {
    TokenExpiredError: 'Your access token has expired.',
    JsonWebTokenError: 'This token is invalid.',
};

// Device tokens share these secrets, so the audience keeps the two kinds from passing for each other.
export const EMPLOYEE_AUDIENCE: ModuleName = 'EMPLOYEES';

// Claims are written in this order: sub, aud, sid, tty, then the library's iat and exp.
const encode = (
    { sub, sid, tty }: Pick<JwtPayload, 'sub' | 'sid' | 'tty'>,
    secret: string,
    expiresIn: number,
): string => jwt.sign({ sub, aud: EMPLOYEE_AUDIENCE, sid, tty }, secret, { expiresIn });

const decode = (token: string): JwtPayload | null => jwt.decode(token) as JwtPayload | null;

export const generateTokens = async (
    user: Pick<AuthUser, 'id'>,
): Promise<{ access_token: string; refresh_token: string }> => {
    const sid = crypto.randomUUID();
    const access_token = encode({ sub: user.id, sid, tty: 'ACCESS' }, jwtAccessSecret(), ACCESS_TTL_SECONDS);
    const refresh_token = encode({ sub: user.id, sid, tty: 'REFRESH' }, jwtRefreshSecret(), REFRESH_TTL_SECONDS);

    await redis.set(REFRESH_TOKEN_KEY(user.id, sid), refresh_token, 'EX', REFRESH_TTL_SECONDS);

    return { access_token, refresh_token };
};

export const rotateAccessToken = (user: Pick<AuthUser, 'id'>, refresh: JwtPayload): string =>
    encode(
        {
            sub: user.id,
            sid: refresh.sid,
            tty: 'ACCESS',
        },
        jwtAccessSecret(),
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

const decodeToken = (token: string, secret: string, tokenType: JwtPayload['tty']): JwtPayload => {
    let decoded: JwtPayload;
    try {
        decoded = jwt.verify(token, secret, { audience: EMPLOYEE_AUDIENCE }) as JwtPayload;
    } catch (e) {
        const error = e as Error & { code?: number };
        error.message = JWT_ERRORS[error.name] || error.message;
        error.code = 401;
        throw error;
    }

    if (decoded.tty !== tokenType || !decoded.sub || !decoded.sid) {
        throw Object.assign(new Error('This token is invalid.'), { code: 401 });
    }

    return decoded;
};

export const verifyAccess = async (token: string): Promise<JwtPayload> => {
    const decoded = decodeToken(token, jwtAccessSecret(), 'ACCESS');

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const blacklisted = await redis.get(BLACKLISTED_TOKEN_KEY(hash));
    if (blacklisted) {
        throw Object.assign(new Error('Token has been revoked.'), { code: 401 });
    }

    return decoded;
};

export const verifyRefresh = async (token: string): Promise<JwtPayload> => {
    const decoded = decodeToken(token, jwtRefreshSecret(), 'REFRESH');

    const stored = await redis.get(REFRESH_TOKEN_KEY(decoded.sub, decoded.sid));
    if (!stored || stored !== token) {
        throw Object.assign(new Error('Refresh token has been revoked.'), { code: 401 });
    }

    return decoded;
};

export const isCurrentSession = async (access: JwtPayload): Promise<boolean> => {
    const stored = await redis.get(REFRESH_TOKEN_KEY(access.sub, access.sid));
    const refresh = stored ? decode(stored) : null;
    if (!refresh?.exp || refresh.exp <= Date.now() / 1000) return false;
    return access.sid === refresh.sid;
};

export const blacklistAccessToken = async (token: string): Promise<void> => {
    const decoded = decode(token);
    if (!decoded || !decoded.exp) return;

    const remaining = decoded.exp - Math.floor(Date.now() / 1000);
    if (remaining <= 0) return;

    const hash = crypto.createHash('sha256').update(token).digest('hex');
    await redis.set(BLACKLISTED_TOKEN_KEY(hash), '1', 'EX', remaining);
};

export const revokeRefreshToken = async (userId: string, sessionId: string): Promise<void> => {
    await redis.del(REFRESH_TOKEN_KEY(userId, sessionId));
};

export const revokeAllRefreshTokens = async (userId: string): Promise<void> => {
    await dropByPattern(REFRESH_TOKENS_PATTERN(userId));
};

const PERMS_CACHE_TTL = 24 * 60 * 60;

export const cachePermissions = (userId: string, permissions: Permission[]): Promise<void> =>
    storeCached(PERMISSIONS_KEY(userId), permissions, PERMS_CACHE_TTL);

export const readCachedPermissions = (userId: string, load: () => Promise<Permission[]>): Promise<Permission[]> =>
    readCached(PERMISSIONS_KEY(userId), load, PERMS_CACHE_TTL);

export const invalidatePermissions = (userId: string): Promise<void> => dropCached([PERMISSIONS_KEY(userId)]);

export const cacheUser = (userId: string, data: AuthUser): Promise<void> =>
    storeCached(USER_KEY(userId), data, ACCESS_TTL_SECONDS);

export const readCachedUser = (userId: string, load: () => Promise<AuthUser | null>): Promise<AuthUser | null> =>
    readCached(USER_KEY(userId), load, ACCESS_TTL_SECONDS, (user) => user !== null);

export const invalidateUser = (userId: string): Promise<void> => dropCached([USER_KEY(userId)]);
