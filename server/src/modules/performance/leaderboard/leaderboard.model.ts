import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { fromZonedWallClock } from 'util/timezone.util';

interface RankedEmployee {
    employee_id: string;
    name: string;
    designation: string;
    avatar_url: string | null;
    points: bigint;
}

export const findLeaderboard = (year: number, limit: number) =>
    prisma.$queryRaw<RankedEmployee[]>`
        SELECT totals.employee_id, e.name, e.designation, e.avatar_url, totals.points
        FROM (
            SELECT scores.employee_id, SUM(scores.points) AS points
            FROM "PerformanceLeaderboard" AS scores
            JOIN "Employee" AS active ON active.id = scores.employee_id AND active.deleted_at IS NULL
            WHERE scores.date >= ${`${year}-01-01`}::date
              AND scores.date < ${`${year + 1}-01-01`}::date
            GROUP BY scores.employee_id
            ORDER BY points DESC, scores.employee_id ASC
            LIMIT ${limit}
        ) AS totals
        JOIN "Employee" AS e ON e.id = totals.employee_id
        ORDER BY totals.points DESC, totals.employee_id ASC
    `;

export const findUnscoredEmployees = (date: Date) => {
    const nextDay = new Date(date);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    return prisma.employee.findMany({
        where: {
            created_at: { lt: fromZonedWallClock(nextDay) },
            deleted_at: null,
            leaderboard_scores: { none: { date } },
        },
        select: { id: true },
    });
};

export const insertDailyScores = (data: Prisma.PerformanceLeaderboardCreateManyInput[]) =>
    prisma.$transaction(async (tx) => {
        // Hold employee rows through insertion so deactivation and deposits are ordered.
        const active = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM "Employee"
            WHERE id = ANY(${data.map((score) => score.employee_id)}::text[]) AND deleted_at IS NULL
            ORDER BY id
            FOR SHARE
        `;
        const activeIds = new Set(active.map(({ id }) => id));
        return tx.performanceLeaderboard.createMany({
            data: data.filter(({ employee_id }) => activeIds.has(employee_id)),
            skipDuplicates: true,
        });
    });
