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
            SELECT employee_id, SUM(points) AS points
            FROM "PerformanceLeaderboard"
            WHERE date >= ${`${year}-01-01`}::date
              AND date < ${`${year + 1}-01-01`}::date
            GROUP BY employee_id
            ORDER BY points DESC, employee_id ASC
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
            OR: [{ deleted_at: null }, { deleted_at: { gt: fromZonedWallClock(date) } }],
            leaderboard_scores: { none: { date } },
        },
        select: { id: true },
    });
};

export const insertDailyScores = (data: Prisma.PerformanceLeaderboardCreateManyInput[]) =>
    prisma.performanceLeaderboard.createMany({ data, skipDuplicates: true });
