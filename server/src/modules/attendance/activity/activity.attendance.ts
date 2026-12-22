import { BREAK_DETECTION_RATIO, HALF_DAY_RATIO, MIN_BREAK_GAP_MINUTES, MIN_MILESTONES } from './activity.constants';
import { ATTENDANCE_MIN } from 'config/env.config';
import type { ActivityDateGroup, ActivityDateResult, ActivityPoint, ActivityWinner } from './activity.types';

const MINUTE_MS = 60_000;
const MIN_BREAK_CADENCE_RATIO = 2;
const NO_BREAK_COST = 2;

const toWinner = ({ id, ts }: ActivityPoint): ActivityWinner => ({ id, center: ts });

export const inferAttendance = (
    { dateKey, points, scheduledStart }: ActivityDateGroup,
    workingHours: number,
    breakDuration: number,
    minEntries = ATTENDANCE_MIN,
): ActivityDateResult => {
    if (points.length < Math.max(minEntries, MIN_MILESTONES)) return { dateKey, winners: null };

    const sorted = [...points].sort((a, b) => a.ts - b.ts);
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    if (first.ts === last.ts) return { dateKey, winners: null };

    const checkInOut = { dateKey, winners: [toWinner(first), toWinner(last)] };
    const scheduledDuration = workingHours * 60 * MINUTE_MS;
    if (breakDuration <= 0 || last.ts - first.ts < scheduledDuration * HALF_DAY_RATIO) return checkInOut;

    const gaps = sorted.slice(1).map((point, index) => point.ts - sorted[index]!.ts);
    const positiveGaps = gaps.filter((gap) => gap > 0).sort((a, b) => a - b);
    const typicalGap = positiveGaps[Math.floor((positiveGaps.length - 1) / 2)]!;
    const expectedBreak = breakDuration * MINUTE_MS;
    const minGap = Math.max(
        MIN_BREAK_GAP_MINUTES * MINUTE_MS,
        expectedBreak * BREAK_DETECTION_RATIO,
        typicalGap * MIN_BREAK_CADENCE_RATIO,
    );
    const scheduledMidpoint = scheduledStart + scheduledDuration / 2;
    const observedMidpoint = (first.ts + last.ts) / 2;
    const expectedMidpoint = (scheduledMidpoint + observedMidpoint) / 2;

    let bestSplit = -1;
    let bestCost = NO_BREAK_COST;
    for (let i = 1; i < gaps.length - 1; i++) {
        const before = sorted[i]!;
        const after = sorted[i + 1]!;
        const gap = gaps[i]!;
        if (gap < minGap || before.ts === first.ts || after.ts === last.ts) continue;

        const midpoint = (before.ts + after.ts) / 2;
        const cost =
            Math.abs(gap - expectedBreak) / expectedBreak +
            Math.abs(midpoint - expectedMidpoint) / Math.max(scheduledDuration, MINUTE_MS);
        if (cost < bestCost) {
            bestCost = cost;
            bestSplit = i;
        }
    }

    if (bestSplit < 0) return checkInOut;
    return {
        dateKey,
        winners: [toWinner(first), toWinner(sorted[bestSplit]!), toWinner(sorted[bestSplit + 1]!), toWinner(last)],
    };
};
