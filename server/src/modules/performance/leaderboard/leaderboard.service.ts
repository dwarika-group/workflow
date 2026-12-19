import { PAGE_SIZE } from 'config/cache.config';
import { dropCached, readCached } from 'util/cacheBuild.util';
import { paginate } from 'util/search.util';
import { findLeaderboard } from './leaderboard.model';
import { LEADERBOARD_LIST_KEY, LEADERBOARD_MIN } from './leaderboard.constants';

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

export const listLeaderboard = async (page = 1) => {
    const ranked = await readCached(LEADERBOARD_LIST_KEY, async () =>
        rankLeaderboard(await findLeaderboard(LEADERBOARD_MAX)),
    );
    const shown = ranked.length < LEADERBOARD_MIN ? [] : ranked;
    const { pageIds, safePage, total_pages } = paginate(
        shown.map(({ employee_id }) => employee_id),
        page,
        PAGE_SIZE,
    );
    const onPage = new Set(pageIds);
    return {
        entries: shown.filter(({ employee_id }) => onPage.has(employee_id)),
        pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages },
    };
};
