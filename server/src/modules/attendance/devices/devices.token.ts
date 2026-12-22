import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { redis } from 'config/cache.config';
import { jwtAccessSecret, jwtRefreshSecret } from 'config/env.config';
import { err } from 'util/errors.util';
import type { ModuleName } from 'util/types.util';
import { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS } from 'util/token.util';
import { DEVICE_PAIR_KEY, DEVICE_REFRESH_TOKEN_KEY } from './devices.constants';

export type DeviceTokenType = 'ACCESS' | 'REFRESH';

// Device tokens share the employee signing secrets, so the audience keeps the two kinds apart.
export const DEVICE_AUDIENCE: ModuleName = 'ATTENDANCE';

export interface DeviceTokenPayload {
    /** The device the token belongs to. */
    sub: string;
    aud?: string;
    /** The pairing, shared by its access and refresh tokens. */
    sid: string;
    tty: DeviceTokenType;
    iat?: number;
    exp?: number;
}

export interface DeviceTokens {
    access_token: string;
    refresh_token: string;
}

const EXPIRED_MESSAGES: Record<DeviceTokenType, string> = {
    ACCESS: 'Your access token has expired.',
    REFRESH: 'Your refresh token has expired.',
};

const SECRETS: Record<DeviceTokenType, () => string> = {
    ACCESS: jwtAccessSecret,
    REFRESH: jwtRefreshSecret,
};

const TTLS: Record<DeviceTokenType, number> = {
    ACCESS: ACCESS_TTL_SECONDS,
    REFRESH: REFRESH_TTL_SECONDS,
};

const sign = ({ sub, sid }: Pick<DeviceTokenPayload, 'sub' | 'sid'>, tty: DeviceTokenType): string =>
    jwt.sign({ sub, aud: DEVICE_AUDIENCE, sid, tty }, SECRETS[tty](), { expiresIn: TTLS[tty] });

const invalidToken = () => err('This token is invalid.', 401);

const decodeDeviceToken = (token: string, type: DeviceTokenType): DeviceTokenPayload => {
    let decoded: Partial<DeviceTokenPayload>;
    try {
        decoded = jwt.verify(token, SECRETS[type](), { audience: DEVICE_AUDIENCE }) as Partial<DeviceTokenPayload>;
    } catch (e) {
        throw (e as Error).name === 'TokenExpiredError' ? err(EXPIRED_MESSAGES[type], 401) : invalidToken();
    }
    if (decoded.tty !== type || typeof decoded.sub !== 'string' || typeof decoded.sid !== 'string') {
        throw invalidToken();
    }
    return decoded as DeviceTokenPayload;
};

const readStoredRefresh = (deviceId: string): Promise<string | null> => redis.get(DEVICE_REFRESH_TOKEN_KEY(deviceId));

export const readBearerToken = (header: string | undefined): string | null =>
    /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? '')?.[1] ?? null;

export const generateDeviceTokens = async (deviceId: string): Promise<{ pairingId: string; auth: DeviceTokens }> => {
    const pairing = { sub: deviceId, sid: crypto.randomUUID() };
    const auth = { access_token: sign(pairing, 'ACCESS'), refresh_token: sign(pairing, 'REFRESH') };
    await redis.set(DEVICE_REFRESH_TOKEN_KEY(deviceId), auth.refresh_token, 'EX', REFRESH_TTL_SECONDS);
    return { pairingId: pairing.sid, auth };
};

export const rotateDeviceAccessToken = (refresh: DeviceTokenPayload): string => sign(refresh, 'ACCESS');

export const verifyDeviceRefresh = async (token: string): Promise<DeviceTokenPayload> => {
    const decoded = decodeDeviceToken(token, 'REFRESH');
    if ((await readStoredRefresh(decoded.sub)) !== token) throw err('Refresh token has been revoked.', 401);
    return decoded;
};

export const isCurrentPairing = async (deviceId: string, pairingId: string): Promise<boolean> => {
    const stored = await readStoredRefresh(deviceId);
    const refresh = stored ? (jwt.decode(stored) as Partial<DeviceTokenPayload> | null) : null;
    if (!refresh?.exp || refresh.exp <= Date.now() / 1000) return false;
    return refresh.sid === pairingId;
};

export const verifyDeviceAccess = async (token: string): Promise<DeviceTokenPayload> => {
    const decoded = decodeDeviceToken(token, 'ACCESS');
    if (!(await isCurrentPairing(decoded.sub, decoded.sid))) {
        throw err('Token has been revoked.', 401);
    }
    return decoded;
};

export const revokeDeviceTokens = async (deviceId: string): Promise<void> => {
    await redis.del(DEVICE_REFRESH_TOKEN_KEY(deviceId), DEVICE_PAIR_KEY(deviceId));
};
