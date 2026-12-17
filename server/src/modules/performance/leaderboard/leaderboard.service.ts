import { getCacheRevision, jitter, redis, REDIS_TTL, singleFlight } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { findLeaderboard } from './leaderboard.model';

const configuredLimit = Number(process.env.LEADERBOARD_MAX);
const LEADERBOARD_MAX = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;
const REVISION_KEY = 'performance:leaderboard:weighted:scale-100000:revision';

const listKey = (revision: string) =>
    `performance:leaderboard:list:weighted:scale-100000:${LEADERBOARD_MAX}:${revision}`;

export const invalidateLeaderboard = async () => {
    const revision = await redis.getdel(REVISION_KEY);
    if (revision) await redis.del(listKey(revision));
};
export const invalidateLeaderboardEmployees = invalidateLeaderboard;

export const listLeaderboard = async () => {
    const revision = await getCacheRevision(REVISION_KEY);
    const key = listKey(revision);
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as Awaited<ReturnType<typeof findLeaderboard>>;

    return singleFlight(key, async () => {
        const rows = await findLeaderboard(LEADERBOARD_MAX);
        await redisRecord.set(key, rows, jitter(REDIS_TTL));
        return rows;
    });
};
