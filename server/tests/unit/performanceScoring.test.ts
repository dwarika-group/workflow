import { describe, expect, it } from 'vitest';
import { gradePoints, scorePerformance } from 'modules/performance/performance.scoring';

const employee = { start_time: '10:00', working_hours: 9, break_duration: 60 };
const completed = { received: 1, completed: 1, delayed: 0, pending: 0 };
const noDelegated = { delegated: 0, completed: 0, delayed: 0, pending: 0 };

describe('shared performance scoring', () => {
    it.each([
        [0, 'A+', 10],
        [-10, 'A-', 9],
        [-20, 'B+', 8],
        [-30, 'B-', 7],
        [-40, 'C+', 6],
        [-50, 'C-', 5],
        [-60, 'D+', 4],
        [-70, 'D-', 3],
        [-80, 'E+', 2],
        [-90, 'E-', 1],
        [-100, 'E-', 1],
    ])('maps score %s to grade %s and %s leaderboard points', (penalty, grade, points) => {
        const result = scorePerformance(completed, noDelegated, [], employee, penalty);
        expect(result.grade).toBe(grade);
        expect(gradePoints(result.grade)).toBe(points);
    });

    it('averages completion and timeliness rates separately for received and delegated tasks', () => {
        const result = scorePerformance(
            { received: 5, completed: 2, delayed: 2, pending: 1 },
            { delegated: 4, completed: 1, delayed: 1, pending: 2 },
            [],
            employee,
            0,
        );
        expect(result.received.score).toBe(-35);
        expect(result.delegated.score).toBe(-50);
    });

    it('returns -100 for empty and entirely unfinished cards', () => {
        const result = scorePerformance(
            { received: 1, completed: 0, delayed: 0, pending: 1 },
            noDelegated,
            [],
            employee,
            0,
        );
        expect(result.received.score).toBe(-100);
        expect(result.delegated.score).toBe(-100);
    });

    it('counts delayed completions and preserves working-hour and break deductions', () => {
        const result = scorePerformance(
            { received: 1, completed: 0, delayed: 1, pending: 0 },
            noDelegated,
            [
                {
                    avg_check_in_time: '10:01',
                    avg_check_out_time: '18:31',
                    avg_work_duration: 450,
                    avg_break_duration: 61,
                },
            ],
            employee,
            0,
        );
        expect(result.received.score).toBe(-50);
        expect(result.grade).toBe('D-');
    });
});
