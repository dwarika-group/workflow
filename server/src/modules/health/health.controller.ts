import type { Request, Response } from 'express';
import { sendError, sendSuccess } from 'util/response.util';
import { fetchHealth } from './health.service';

export const showHealth = async (req: Request, res: Response) => {
    const { healthy, health } = await fetchHealth();
    if (!healthy) return sendError(res).message('Server is unhealthy.').data(health).code(503).send();
    return sendSuccess(res).message('Server is healthy.').data(health).send();
};
