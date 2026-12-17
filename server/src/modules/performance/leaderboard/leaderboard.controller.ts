import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { listLeaderboard } from './leaderboard.service';

export const list = async (_req: Request, res: Response) =>
    sendSuccess(res)
        .data(await listLeaderboard())
        .send();
