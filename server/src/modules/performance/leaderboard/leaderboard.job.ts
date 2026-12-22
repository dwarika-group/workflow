import { PERFORMANCE_TIME_ZONE } from '../performance.constants';
import { emitToAll } from 'core/emitter';
import { scheduleDailyAtMidnight } from 'job/manager.job';
import { fromZonedWallClock, previousZonedDay } from 'util/timezone.util';
import logger from 'util/logger.util';
import { run as generateAttendance } from 'modules/attendance/activity/activity.job';
import { score } from '../performance.service';
import { gradePoints } from '../performance.scoring';
import { deleteExpiredScores, findEmployeesForDay, upsertDailyScores } from './leaderboard.model';
import { invalidateLeaderboard } from './leaderboard.service';

const EMPLOYEES_PER_BATCH = 4;

export const run = async (date = previousZonedDay(PERFORMANCE_TIME_ZONE)): Promise<void> => {
    const { count: removed } = await deleteExpiredScores();
    const day = fromZonedWallClock(date, PERFORMANCE_TIME_ZONE);
    const employees = await findEmployeesForDay(date);
    const scores = [];
    for (let offset = 0; offset < employees.length; offset += EMPLOYEES_PER_BATCH) {
        const batch = await Promise.all(
            employees.slice(offset, offset + EMPLOYEES_PER_BATCH).map(async ({ id }) => {
                const { grade } = await score(id, day, day);
                return { employee_id: id, points: gradePoints(grade), date };
            }),
        );
        scores.push(...batch);
    }
    const written = scores.length ? await upsertDailyScores(scores) : 0;
    if (written || removed) {
        await invalidateLeaderboard();
        emitToAll('performance:leaderboard:update', { date: date.toISOString().slice(0, 10) });
    }
};

let pendingDate: Date | undefined;

export const start = scheduleDailyAtMidnight(
    async () => {
        pendingDate ??= previousZonedDay(PERFORMANCE_TIME_ZONE);
        await generateAttendance();
        await run(pendingDate);
        pendingDate = undefined;
    },
    (error) => {
        logger.error(`[PerformanceLeaderboardJob] Run failed: ${(error as Error).message}`);
    },
    PERFORMANCE_TIME_ZONE,
);
