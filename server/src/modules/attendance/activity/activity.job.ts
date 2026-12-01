import path from 'path';
import { Worker } from 'worker_threads';
import logger from 'util/logger.util';
import { emitToAll } from 'core/emitter';
import { scheduleDailyAtMidnight } from 'job/manager.job';
import { fromZonedWallClock, toZonedDateKey, toNaiveZonedTimestamp } from 'util/timezone.util';
import { SYSTEM_DEVICE_ID } from 'modules/attendance/devices/devices.constants';
import { createAttendanceBatch } from 'modules/attendance/records/records.service';
import { findUnexecutedBefore, markExecutedBatch, markProcessedBatch } from './activity.model';
import { MILESTONE_STATUSES } from './activity.constants';
import type { ActivityDateGroup, ActivityWorkerInput, ActivityWorkerResult } from './activity.types';

const WORKER_PATH = path.join(__dirname, `activity.worker.${__filename.endsWith('.ts') ? 'ts' : 'js'}`);

const runWorker = (input: ActivityWorkerInput): Promise<ActivityWorkerResult> =>
    new Promise((resolve, reject) => {
        const worker = new Worker(WORKER_PATH, { workerData: input });
        worker.once('message', (result: ActivityWorkerResult) => resolve(result));
        worker.once('error', reject);
        worker.once('exit', (code) => {
            if (code !== 0) reject(new Error(`Worker stopped with exit code ${code}`));
        });
    });

export const run = async (): Promise<void> => {
    const now = new Date();
    const todayKey = toZonedDateKey(now);
    const rows = await findUnexecutedBefore(now);
    if (rows.length === 0) return;

    const byEmployee = new Map<string, typeof rows>();
    for (const row of rows) {
        if (!byEmployee.has(row.employee_id)) byEmployee.set(row.employee_id, []);
        byEmployee.get(row.employee_id)!.push(row);
    }

    await Promise.all(
        [...byEmployee.entries()].map(async ([employeeId, employeeRows]) => {
            const { start_time, working_hours, break_duration } = employeeRows[0]!.employee;
            const windows = new Map<string, { start: number; end: number }>();
            const windowFor = (dateKey: string) => {
                const existing = windows.get(dateKey);
                if (existing) return existing;
                const [hour = 0, minute = 0] = start_time.split(':').map(Number);
                const wallClock = new Date(`${dateKey}T00:00:00Z`);
                wallClock.setUTCHours(hour, minute);
                const start = fromZonedWallClock(wallClock).getTime();
                const window = { start, end: start + working_hours * 60 * 60 * 1000 };
                windows.set(dateKey, window);
                return window;
            };

            const byDate = new Map<string, ActivityDateGroup>();
            const outsideWindowIds: string[] = [];
            for (const { id, created_at } of employeeRows) {
                let dateKey = toZonedDateKey(created_at);
                const ts = created_at.getTime();
                let window = windowFor(dateKey);
                if (ts < window.start) {
                    const previousDate = new Date(`${dateKey}T00:00:00Z`);
                    previousDate.setUTCDate(previousDate.getUTCDate() - 1);
                    const previousKey = previousDate.toISOString().slice(0, 10);
                    const previousWindow = windowFor(previousKey);
                    if (ts >= previousWindow.start && ts <= previousWindow.end) {
                        dateKey = previousKey;
                        window = previousWindow;
                    }
                }

                if (dateKey >= todayKey) continue;
                if (ts < window.start || ts > window.end) {
                    outsideWindowIds.push(id);
                    continue;
                }
                if (window.end > now.getTime()) continue;
                let group = byDate.get(dateKey);
                if (!group) {
                    group = { dateKey, points: [] };
                    byDate.set(dateKey, group);
                }
                group.points.push({ id, ts });
            }
            try {
                if (outsideWindowIds.length > 0) await markProcessedBatch(outsideWindowIds, now);
                if (byDate.size === 0) return;

                const { results } = await runWorker({
                    employeeId,
                    workingHours: working_hours,
                    breakDuration: break_duration,
                    groups: [...byDate.values()],
                });
                const processedAt = new Date();

                for (const { dateKey, winners } of results) {
                    const allIds = byDate.get(dateKey)?.points.map(({ id }) => id) ?? [];

                    if (!winners) {
                        logger.warn(`[EmployeeActivityJob] insufficient activity for ${employeeId} on ${dateKey}`);
                        if (allIds.length > 0) await markProcessedBatch(allIds, processedAt);
                        continue;
                    }

                    const records = await createAttendanceBatch(
                        winners.map(({ center }, i) => ({
                            employee_id: employeeId,
                            device_id: SYSTEM_DEVICE_ID,
                            status: MILESTONE_STATUSES[i]!,
                            checked_at: toNaiveZonedTimestamp(center),
                        })),
                    );
                    records.forEach((record) => emitToAll('attendance:records:create', { record }));
                    await markExecutedBatch(winners);

                    const winnerIds = new Set(winners.map((w) => w.id));
                    const loserIds = allIds.filter((id) => !winnerIds.has(id));
                    if (loserIds.length > 0) await markProcessedBatch(loserIds, processedAt);
                }
            } catch (e) {
                logger.error(`[EmployeeActivityJob] failed for employee ${employeeId}: ${(e as Error).message}`);
            }
        }),
    );
};

export const start = scheduleDailyAtMidnight(run, (error) => {
    logger.error(`[EmployeeActivityJob] Run failed: ${(error as Error).message}`);
});
