import { PERFORMANCE_TIME_ZONE } from '../performance.constants';
import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { fromZonedWallClock, toZonedUTCDay } from 'util/timezone.util';
import { LEADERBOARD_SCORE_SCALE, LEADERBOARD_WINDOW_MONTHS } from './leaderboard.constants';

const PRIOR_DAYS = 10;
const PRIOR_POINTS_PER_DAY = 5;
const TOP_POINTS = 10;

const leaderboardStart = (): Date => {
    const day = toZonedUTCDay(new Date(), PERFORMANCE_TIME_ZONE);
    day.setUTCMonth(day.getUTCMonth() - LEADERBOARD_WINDOW_MONTHS);
    return day;
};

interface RankedEmployee {
    employee_id: string;
    numerator: number;
    denominator: number;
    rankScore: number;
}

export const findLeaderboard = (limit: number) =>
    prisma.$queryRaw<RankedEmployee[]>`
        WITH totals AS (
            SELECT employee_id,
                SUM(points * (${TOP_POINTS} + 1 - points)) AS points,
                SUM(${TOP_POINTS} + 1 - points) AS days
            FROM "PerformanceLeaderboard"
            GROUP BY employee_id
        ), scores AS (
            SELECT active.id AS employee_id,
                COALESCE(totals.points, 0) + ${PRIOR_DAYS * PRIOR_POINTS_PER_DAY} AS numerator,
                COALESCE(totals.days, 0) + ${PRIOR_DAYS} AS denominator
            FROM "Employee" AS active
            LEFT JOIN totals ON totals.employee_id = active.id
            WHERE active.deleted_at IS NULL
        )
        SELECT employee_id, numerator::int, denominator::int,
            ROUND(${LEADERBOARD_SCORE_SCALE} * numerator::numeric / denominator)::int AS "rankScore"
        FROM scores
        ORDER BY numerator::numeric / denominator DESC, employee_id ASC
        LIMIT ${limit}
    `;

export const deleteExpiredScores = () =>
    prisma.performanceLeaderboard.deleteMany({ where: { date: { lt: leaderboardStart() } } });

export const findEmployeesForDay = (date: Date) => {
    const nextDay = new Date(date);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    return prisma.employee.findMany({
        where: { created_at: { lt: fromZonedWallClock(nextDay, PERFORMANCE_TIME_ZONE) }, deleted_at: null },
        select: { id: true },
    });
};

export const upsertDailyScores = (data: Prisma.PerformanceLeaderboardCreateManyInput[]) =>
    prisma.$transaction(
        async (tx) => {
            const active = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM "Employee"
            WHERE id = ANY(${data.map((score) => score.employee_id)}::text[]) AND deleted_at IS NULL
            ORDER BY id
            FOR SHARE
        `;
            const scores = new Map(data.map((row) => [row.employee_id, row]));
            for (const { id } of active) {
                const row = scores.get(id)!;
                await tx.performanceLeaderboard.upsert({
                    where: { employee_id_date: { employee_id: id, date: row.date } },
                    create: row,
                    update: { points: row.points },
                });
            }
            return active.length;
        },
        { timeout: 30_000 },
    );
