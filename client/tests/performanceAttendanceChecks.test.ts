import { describe, expect, it } from 'vitest';
import { checkInPasses, officeHrsPasses, oooMinutesPasses } from 'features/performance/analyze/utility/attendance';

describe('attendance deduction checks', () => {
    it('office hours compares the average in minutes with the contract in hours', () => {
        expect(officeHrsPasses(540, 9)).toBe(1);
        expect(officeHrsPasses(600, 9)).toBe(1);
        expect(officeHrsPasses(539, 9)).toBe(0);
    });

    it('an average of 7h 30m no longer passes a 9 hour contract', () => {
        expect(officeHrsPasses(450, 9)).toBe(0);
    });

    it('no recorded work duration fails the office hours check', () => {
        expect(officeHrsPasses(0, 9)).toBe(0);
    });

    it('check-in passes up to and including the scheduled start', () => {
        expect(checkInPasses('09:55', '10:00')).toBe(1);
        expect(checkInPasses('10:00', '10:00')).toBe(1);
        expect(checkInPasses('10:01', '10:00')).toBe(0);
    });

    it('breaks pass up to and including the allowance, in minutes', () => {
        expect(oooMinutesPasses(60, 60)).toBe(1);
        expect(oooMinutesPasses(45, 60)).toBe(1);
        expect(oooMinutesPasses(61, 60)).toBe(0);
    });
});
