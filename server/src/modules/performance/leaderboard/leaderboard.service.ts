import { err } from 'util/errors.util';
import { dropCached, readCached } from 'util/cacheBuild.util';
import { findLeaderboard } from './leaderboard.model';
import { LEADERBOARD_LIST_KEY } from './leaderboard.constants';

const configuredLimit = Number(process.env.LEADERBOARD_MAX);
const LEADERBOARD_MAX = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 ? configuredLimit : 10;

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

export const invalidateLeaderboard = (): Promise<void> => dropCached([LEADERBOARD_LIST_KEY]);

export const listLeaderboard = async () => {
    const entries = await readCached(LEADERBOARD_LIST_KEY, async () =>
        rankLeaderboard(await findLeaderboard(LEADERBOARD_MAX)),
    );
    if (entries.length < LEADERBOARD_MAX) throw err('Not enough data yet.', 409);
    return entries;
};
