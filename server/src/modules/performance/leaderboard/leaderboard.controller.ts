import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { listLeaderboard } from './leaderboard.service';
import type { LeaderboardQuery } from './leaderboard.validation';

export const list = async (req: Request, res: Response) => {
    const { year } = req.query as unknown as LeaderboardQuery;
    return sendSuccess(res)
        .data(await listLeaderboard(year))
        .send();
};
