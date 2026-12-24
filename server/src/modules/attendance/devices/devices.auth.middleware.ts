import type { Request, Response, NextFunction } from 'express';
import logger from 'util/logger.util';
import { sendError } from 'util/response.util';
import { err, type HttpError } from 'util/errors.util';
import { fetchCachedDevice } from './devices.cache';
import { readBearerToken, verifyDeviceAccess, verifyDeviceRefresh, type DeviceTokenPayload } from './devices.token';
import type { ShapedDevice } from './devices.types';

export interface AuthDevice {
    device: ShapedDevice;
    token: DeviceTokenPayload;
}

declare global {
    namespace Express {
        interface Request {
            device?: AuthDevice;
        }
    }
}

export const authenticateDevice = async (
    token: string | null,
    deviceId: string,
    verifyFn: (token: string) => Promise<DeviceTokenPayload>,
): Promise<AuthDevice> => {
    if (!token) throw err('Authentication is required here.', 401);
    const decoded = await verifyFn(token);
    if (decoded.sub !== deviceId) throw err('This token is invalid.', 401);
    const device = await fetchCachedDevice(deviceId);
    if (!device) throw err('Device no longer exists.', 404);
    if (device.status === 'DISABLED') throw err('Device is disabled.', 403);
    return { device, token: decoded };
};

const AUTH_CODES = new Set([401, 403, 404]);

const deviceAuth =
    (verifyFn: (token: string) => Promise<DeviceTokenPayload>) =>
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            req.device = await authenticateDevice(
                readBearerToken(req.headers.authorization),
                String(req.params.device_id),
                verifyFn,
            );
            next();
        } catch (e) {
            const error = e as HttpError;
            const known = AUTH_CODES.has(error.code ?? 0);
            logger.warn(`[DeviceAuth] ${req.method} ${req.originalUrl} - ${error.message}`);
            return sendError(res)
                .message(known ? error.message : 'Authentication is temporarily unavailable.')
                .code(known ? error.code : 503)
                .send();
        }
    };

export const deviceAccess = deviceAuth(verifyDeviceAccess);

export const deviceRefresh = deviceAuth(verifyDeviceRefresh);
