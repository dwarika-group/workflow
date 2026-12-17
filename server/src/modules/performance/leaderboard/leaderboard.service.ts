import { jitter, redis, REDIS_TTL } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { findLeaderboard } from './leaderboard.model';

const configuredLimit = Number(process.env.LEADERBOARD_MAX);
const LEADERBOARD_MAX = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;
const LIST_KEY = `performance:leaderboard:list:v1:${LEADERBOARD_MAX}`;

export const rankLeaderboard = (rows: Awaited<ReturnType<typeof findLeaderboard>>) => {
    let rank = 0;
    return rows.map(({ employee_id, rankScore, numerator, denominator }, index) => {
        const previous = rows[index - 1];
        if (
            !previous ||
            BigInt(numerator) * BigInt(previous.denominator) !== BigInt(previous.numerator) * BigInt(denominator)
        ) {
            rank += 1;
        }
        return { employee_id, rank, rankScore };
    });
};

type LeaderboardList = ReturnType<typeof rankLeaderboard>;

let building: Promise<LeaderboardList> | null = null;

export const invalidateLeaderboard = async () => {
    await redis.del(LIST_KEY);
    if (!building) return;
    await building.catch(() => {});
    await redis.del(LIST_KEY);
};
export const invalidateLeaderboardEmployees = invalidateLeaderboard;

export const listLeaderboard = async (): Promise<LeaderboardList> => {
    const cached = await redisRecord.get(LIST_KEY);
    if (cached) return JSON.parse(cached) as LeaderboardList;

    building ??= (async () => {
        const list = rankLeaderboard(await findLeaderboard(LEADERBOARD_MAX));
        await redisRecord.set(LIST_KEY, list, jitter(REDIS_TTL));
        return list;
    })().finally(() => {
        building = null;
    });
    return building;
};
