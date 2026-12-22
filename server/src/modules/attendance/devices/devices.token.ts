import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { redis } from 'config/cache.config';
import { jwtAccessSecret, jwtRefreshSecret } from 'config/env.config';
import { err } from 'util/errors.util';
import { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS } from 'util/token.util';
import { DEVICE_PAIR_KEY, DEVICE_REFRESH_TOKEN_KEY } from './devices.constants';

export type DeviceTokenType = 'device_access' | 'device_refresh';

export interface DeviceTokenPayload {
    device_id: string;
    pairing_id: string;
    pairing_expires_at: number;
    type: DeviceTokenType;
    iat?: number;
    exp?: number;
}

export interface DeviceTokens {
    access_token: string;
    refresh_token: string;
}

const EXPIRED_MESSAGES: Record<DeviceTokenType, string> = {
    device_access: 'Your access token has expired.',
    device_refresh: 'Your refresh token has expired.',
};

const SECRETS: Record<DeviceTokenType, () => string> = {
    device_access: jwtAccessSecret,
    device_refresh: jwtRefreshSecret,
};

const TTLS: Record<DeviceTokenType, number> = {
    device_access: ACCESS_TTL_SECONDS,
    device_refresh: REFRESH_TTL_SECONDS,
};

const sign = (pairing: Omit<DeviceTokenPayload, 'type'>, type: DeviceTokenType): string =>
    jwt.sign({ ...pairing, type }, SECRETS[type](), { expiresIn: TTLS[type] });

const invalidToken = () => err('This token is invalid.', 401);

const decodeDeviceToken = (token: string, type: DeviceTokenType): DeviceTokenPayload => {
    let decoded: Partial<DeviceTokenPayload>;
    try {
        decoded = jwt.verify(token, SECRETS[type]()) as Partial<DeviceTokenPayload>;
    } catch (e) {
        throw (e as Error).name === 'TokenExpiredError' ? err(EXPIRED_MESSAGES[type], 401) : invalidToken();
    }
    if (decoded.type !== type || typeof decoded.device_id !== 'string' || typeof decoded.pairing_id !== 'string') {
        throw invalidToken();
    }
    return decoded as DeviceTokenPayload;
};

const readStoredRefresh = (deviceId: string): Promise<string | null> => redis.get(DEVICE_REFRESH_TOKEN_KEY(deviceId));

export const readBearerToken = (header: string | undefined): string | null =>
    /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? '')?.[1] ?? null;

export const generateDeviceTokens = async (deviceId: string): Promise<{ pairingId: string; auth: DeviceTokens }> => {
    const pairing = {
        device_id: deviceId,
        pairing_id: crypto.randomUUID(),
        pairing_expires_at: Math.floor(Date.now() / 1000) + REFRESH_TTL_SECONDS,
    };
    const auth = { access_token: sign(pairing, 'device_access'), refresh_token: sign(pairing, 'device_refresh') };
    await redis.set(DEVICE_REFRESH_TOKEN_KEY(deviceId), auth.refresh_token, 'EX', REFRESH_TTL_SECONDS);
    return { pairingId: pairing.pairing_id, auth };
};

export const rotateDeviceAccessToken = ({ device_id, pairing_id, pairing_expires_at }: DeviceTokenPayload): string =>
    sign({ device_id, pairing_id, pairing_expires_at }, 'device_access');

export const verifyDeviceRefresh = async (token: string): Promise<DeviceTokenPayload> => {
    const decoded = decodeDeviceToken(token, 'device_refresh');
    if ((await readStoredRefresh(decoded.device_id)) !== token) throw err('Refresh token has been revoked.', 401);
    return decoded;
};

export const isCurrentPairing = async (deviceId: string, pairingId: string): Promise<boolean> => {
    const stored = await readStoredRefresh(deviceId);
    const refresh = stored ? (jwt.decode(stored) as Partial<DeviceTokenPayload> | null) : null;
    if (!refresh?.exp || refresh.exp <= Date.now() / 1000) return false;
    return refresh.pairing_id === pairingId;
};

export const verifyDeviceAccess = async (token: string): Promise<DeviceTokenPayload> => {
    const decoded = decodeDeviceToken(token, 'device_access');
    if (!(await isCurrentPairing(decoded.device_id, decoded.pairing_id))) {
        throw err('Token has been revoked.', 401);
    }
    return decoded;
};

export const revokeDeviceTokens = async (deviceId: string): Promise<void> => {
    await redis.del(DEVICE_REFRESH_TOKEN_KEY(deviceId), DEVICE_PAIR_KEY(deviceId));
};
