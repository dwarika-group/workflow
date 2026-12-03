import { scheduleDailyAtMidnight } from 'job/manager.job';
import { fromZonedWallClock, previousZonedDay } from 'util/timezone.util';
import logger from 'util/logger.util';
import { run as generateAttendance } from 'modules/attendance/activity/activity.job';
import { buildAnalysis } from '../analyze/analyze.service';
import { gradePoints } from '../performance.scoring';
import { findUnscoredEmployees, insertDailyScores } from './leaderboard.model';
import { invalidateLeaderboard } from './leaderboard.service';

const EMPLOYEES_PER_BATCH = 4;

export const run = async (date = previousZonedDay()): Promise<void> => {
    const day = fromZonedWallClock(date);
    const employees = await findUnscoredEmployees(date);
    const scores = [];
    for (let offset = 0; offset < employees.length; offset += EMPLOYEES_PER_BATCH) {
        const batch = await Promise.all(
            employees.slice(offset, offset + EMPLOYEES_PER_BATCH).map(async ({ id }) => {
                const { grade } = await buildAnalysis(id, { from: day, to: day }, false);
                return { employee_id: id, points: gradePoints(grade), date };
            }),
        );
        scores.push(...batch);
    }
    if (scores.length) await insertDailyScores(scores);
    await invalidateLeaderboard(date.getUTCFullYear());
};

export const start = scheduleDailyAtMidnight(
    async () => {
        const date = previousZonedDay();
        await generateAttendance();
        await run(date);
    },
    (error) => {
        logger.error(`[PerformanceLeaderboardJob] Run failed: ${(error as Error).message}`);
    },
);
