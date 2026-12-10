import { describe, expect, it } from 'vitest';
import {
    deviceScore,
    gradeForComponents,
    gradeForScore,
    gradePoints,
    taskScore,
} from 'modules/performance/performance.scoring';

const employee = { start_time: '09:00', working_hours: 8, break_duration: 60 };
const perfectDay = { checkIn: 540, checkOut: 1080, workMinutes: 480, breakMinutes: 60 };

describe('performance scoring', () => {
    it.each([
        [0, 'A+', 10],
        [-9.99, 'A+', 10],
        [-10, 'A-', 9],
        [-19.99, 'A-', 9],
        [-20, 'B+', 8],
        [-30, 'B-', 7],
        [-40, 'C+', 6],
        [-50, 'C-', 5],
        [-60, 'D+', 4],
        [-70, 'D-', 3],
        [-80, 'E+', 2],
        [-90, 'E-', 1],
        [-100, 'E-', 1],
    ] as const)('maps %s to %s and %s points', (value, grade, points) => {
        expect(gradeForScore(value)).toBe(grade);
        expect(gradePoints(grade)).toBe(points);
    });

    it('scores totals after counting completed on time, completed late, and pending', () => {
        expect(taskScore({ total: 0, completed: 0, delayed: 0, pending: 0 })).toBe(-100);
        expect(taskScore({ total: 7, completed: 0, delayed: 0, pending: 7 })).toBe(-100);
        expect(taskScore({ total: 5, completed: 2, delayed: 2, pending: 1 })).toBe(-35);
        expect(taskScore({ total: 4, completed: 1, delayed: 1, pending: 2 })).toBe(-50);
        expect(taskScore({ total: 4, completed: 4, delayed: 0, pending: 0 })).toBe(0);
    });

    it('tests each day at actual precision and counts missing days or punches as failed checks', () => {
        expect(deviceScore([perfectDay], 1, employee)).toBe(0);
        for (const update of [
            { checkIn: 540 + 1 / 60 },
            { workMinutes: 480 - 1 / 60 },
            { breakMinutes: 60 + 1 / 60 },
        ]) {
            expect(deviceScore([{ ...perfectDay, ...update }], 1, employee)).toBeCloseTo(-100 / 3);
        }
        expect(deviceScore([{ ...perfectDay, workMinutes: null, breakMinutes: null }], 1, employee)).toBeCloseTo(
            -200 / 3,
        );
        expect(deviceScore([perfectDay], 2, employee)).toBe(-50);
        expect(deviceScore([perfectDay, { ...perfectDay, checkIn: 541 }], 2, employee)).toBeCloseTo(-100 / 6);
    });

    it('averages both task scores and each device or one missing-attendance score', () => {
        expect(gradeForComponents(-100, -100, [])).toBe('E-');
        expect(gradeForComponents(0, 0, [])).toBe('B-');
        expect(gradeForComponents(0, 0, [0, -100])).toBe('B+');
        expect(gradeForComponents(0, 0, [0, 0])).toBe('A+');
        expect(gradeForComponents(0, -100, [0])).toBe('B-');
    });
});
