import { parentPort, workerData } from 'worker_threads';
import {
    MIN_MILESTONES,
    MIN_ACTIVITY_ENTRIES,
    HALF_DAY_RATIO,
    BREAK_DETECTION_RATIO,
    MIN_BREAK_GAP_MINUTES,
} from './activity.constants';
import type {
    ActivityDateResult,
    ActivityPoint,
    ActivityWinner,
    ActivityWorkerInput,
    ActivityWorkerResult,
} from './activity.types';

const { employeeId, workingHours, breakDuration, groups } = workerData as ActivityWorkerInput;

const toWinner = (point: ActivityPoint): ActivityWinner => ({ id: point.id, center: point.ts });

const MS_PER_MIN = 60 * 1000;
const halfDayMs = workingHours * 60 * MS_PER_MIN * HALF_DAY_RATIO;
const breakThresholdMs =
    breakDuration > 0 ? Math.max(MIN_BREAK_GAP_MINUTES, breakDuration * BREAK_DETECTION_RATIO) * MS_PER_MIN : Infinity;

const results: ActivityDateResult[] = groups.map(({ dateKey, points }) => {
    if (points.length < Math.max(MIN_ACTIVITY_ENTRIES, MIN_MILESTONES)) return { dateKey, winners: null };

    const sorted = [...points].sort((a, b) => a.ts - b.ts);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const checkInOut = [toWinner(first), toWinner(last)];

    if (last.ts - first.ts < halfDayMs) return { dateKey, winners: checkInOut };

    let splitIndex = 0;
    let biggestGap = -Infinity;
    for (let i = 0; i + 1 < sorted.length; i++) {
        const gap = sorted[i + 1]!.ts - sorted[i]!.ts;
        if (gap > biggestGap) {
            biggestGap = gap;
            splitIndex = i;
        }
    }

    if (biggestGap < breakThresholdMs) return { dateKey, winners: checkInOut };

    const before = sorted.slice(0, splitIndex + 1);
    const after = sorted.slice(splitIndex + 1);

    const winners: ActivityWinner[] = [
        toWinner(before[0]!),
        toWinner(before[before.length - 1]!),
        toWinner(after[0]!),
        toWinner(after[after.length - 1]!),
    ];

    return { dateKey, winners };
});

parentPort!.postMessage({ employeeId, results } satisfies ActivityWorkerResult);
