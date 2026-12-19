import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { listLeaderboard } from './leaderboard.service';
import type { ListQuery } from './leaderboard.validation';

export const list = async (req: Request, res: Response) => {
    const { page } = req.query as unknown as ListQuery;
    return sendSuccess(res)
        .data(await listLeaderboard(page))
        .send();
};
