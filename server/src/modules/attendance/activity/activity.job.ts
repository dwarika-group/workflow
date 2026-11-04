import path from 'path';
import { Worker } from 'worker_threads';
import logger from 'util/logger.util';
import { emitToAll } from 'core/emitter';
import { register } from 'job/manager.job';
import { isZonedMidnightHour, toZonedUTCDay, toZonedDateKey, toNaiveZonedTimestamp } from 'util/timezone.util';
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
    const todayStart = toZonedUTCDay(new Date());
    const rows = await findUnexecutedBefore(todayStart);
    if (rows.length === 0) return;

    const byEmployee = new Map<string, typeof rows>();
    for (const row of rows) {
        if (!byEmployee.has(row.employee_id)) byEmployee.set(row.employee_id, []);
        byEmployee.get(row.employee_id)!.push(row);
    }

    await Promise.all(
        [...byEmployee.entries()].map(async ([employeeId, employeeRows]) => {
            const byDate = new Map<string, typeof rows>();
            for (const row of employeeRows) {
                const dateKey = toZonedDateKey(row.created_at);
                if (!byDate.has(dateKey)) byDate.set(dateKey, []);
                byDate.get(dateKey)!.push(row);
            }

            const groups: ActivityDateGroup[] = [...byDate.entries()].map(([dateKey, dateRows]) => ({
                dateKey,
                points: dateRows.map((r) => ({ id: r.id, ts: r.created_at.getTime() })),
            }));

            const idsByDate = new Map(groups.map((g) => [g.dateKey, g.points.map((p) => p.id)]));
            const { working_hours, break_duration } = employeeRows[0]!.employee;

            try {
                const { results } = await runWorker({
                    employeeId,
                    workingHours: working_hours,
                    breakDuration: break_duration,
                    groups,
                });
                const processedAt = new Date();

                for (const { dateKey, winners } of results) {
                    const allIds = idsByDate.get(dateKey) ?? [];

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

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[EmployeeActivityJob] Run failed: ${e.message}`));
    register(() => {
        if (isZonedMidnightHour()) {
            run().catch((e: Error) => logger.error(`[EmployeeActivityJob] Run failed: ${e.message}`));
        }
    });
};
