import crypto from 'crypto';
import type { Request } from 'express';

export const getDeviceCode = (req: Request): string => {
    const parts = [req.headers['x-device-id'] || '', req.headers['user-agent'] || '', req.ip || '', req.user?.id || ''];

    return crypto.createHash('sha256').update(parts.join(':')).digest('hex');
};
