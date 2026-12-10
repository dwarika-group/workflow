import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { listLeaderboard } from './leaderboard.service';

export const rankLeaderboard = (rows: Awaited<ReturnType<typeof listLeaderboard>>) => {
    let rank = 0;
    return rows.map(({ employee_id, rankScore, numerator, denominator }, index) => {
        const previous = rows[index - 1];
        if (
            !previous ||
            BigInt(numerator) * BigInt(previous.denominator) !== BigInt(previous.numerator) * BigInt(denominator)
        ) {
            rank = index + 1;
        }
        return { employee_id, rank, rankScore };
    });
};

export const list = async (_req: Request, res: Response) =>
    sendSuccess(res)
        .data(rankLeaderboard(await listLeaderboard()))
        .send();
