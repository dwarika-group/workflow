import { getCacheRevision, jitter, redis, REDIS_TTL, singleFlight } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { findLeaderboard } from './leaderboard.model';

const configuredLimit = Number(process.env.LEADERBOARD_MAX);
const LEADERBOARD_MAX = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;
const employeeRevisionKey = 'performance:leaderboard:employees:revision';
const revisionKey = (year: number) => `performance:leaderboard:revision:${year}`;

export const invalidateLeaderboard = (year: number) => redis.del(revisionKey(year));

export const invalidateLeaderboardEmployees = () => redis.del(employeeRevisionKey);

export const listLeaderboard = async (year: number) => {
    const [revision, employeeRevision] = await Promise.all([
        getCacheRevision(revisionKey(year)),
        getCacheRevision(employeeRevisionKey),
    ]);
    const key = `performance:leaderboard:list:v7:${year}:${LEADERBOARD_MAX}:${revision}:${employeeRevision}`;
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as LeaderboardEntry[];

    return singleFlight(key, async () => {
        const rows = await findLeaderboard(year, LEADERBOARD_MAX);
        const entries = rows.map(({ points, ...row }, index) => ({
            ...row,
            rank: index + 1,
            points: Number(points),
        }));
        await redisRecord.set(key, entries, jitter(REDIS_TTL));
        return entries;
    });
};

export type LeaderboardEntry = Omit<Awaited<ReturnType<typeof findLeaderboard>>[number], 'points'> & {
    rank: number;
    points: number;
};
