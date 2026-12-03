import { afterEach, describe, expect, it, vi } from 'vitest';
import { getNextRepeatAt } from 'modules/broadcasts/broadcasts.schedule';
import { zonedDateAtMinutes } from 'util/timezone.util';
import type { Frequency } from 'util/repeating.util';

const isRepeatDue = (scheduledAt: Date, frequency: Frequency, executedAt: Date): boolean =>
    getNextRepeatAt(scheduledAt, frequency, executedAt) <= new Date();

const at = (day: string, hour: number, minute = 0) => zonedDateAtMinutes(`${day}T12:00:00Z`, hour * 60 + minute);
const now = (day: string, hour: number, minute = 0) => vi.setSystemTime(at(day, hour, minute));

afterEach(() => {
    vi.useRealTimers();
});

describe('getNextRepeatAt', () => {
    it('is not due on the repeat day until the chosen hour', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-30', 9);
        const executedAt = at('2026-10-01', 9, 0);

        now('2026-10-02', 0, 30);
        expect(isRepeatDue(scheduledAt, 'DAILY', executedAt)).toBe(false);
        now('2026-10-02', 8, 59);
        expect(isRepeatDue(scheduledAt, 'DAILY', executedAt)).toBe(false);
    });

    it('is due from the chosen hour onwards on the repeat day', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-30', 9);
        const executedAt = at('2026-10-01', 9, 0);

        now('2026-10-02', 9);
        expect(isRepeatDue(scheduledAt, 'DAILY', executedAt)).toBe(true);
        now('2026-10-02', 23, 30);
        expect(isRepeatDue(scheduledAt, 'DAILY', executedAt)).toBe(true);
    });

    it('is not due again once it has gone out that day', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-30', 9);
        const executedAt = at('2026-10-02', 9, 0);

        now('2026-10-02', 12);
        expect(isRepeatDue(scheduledAt, 'DAILY', executedAt)).toBe(false);
    });

    it('is due straight away for a missed day, whatever the hour', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-28', 15);
        const executedAt = at('2026-09-29', 15, 0);

        now('2026-10-02', 0, 30);
        expect(isRepeatDue(scheduledAt, 'DAILY', executedAt)).toBe(true);
    });

    it('waits for the chosen hour on a weekly repeat day, too', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-21', 10);
        const executedAt = at('2026-09-28', 10, 0);

        now('2026-10-05', 9, 59);
        expect(isRepeatDue(scheduledAt, 'WEEKLY', executedAt)).toBe(false);
        now('2026-10-05', 10);
        expect(isRepeatDue(scheduledAt, 'WEEKLY', executedAt)).toBe(true);
    });

    it('repeats semiannually six calendar months later at the same local time', () => {
        const start = at('2026-09-21', 10);
        expect(getNextRepeatAt(start, 'SEMIANNUALLY', start)).toEqual(at('2027-03-21', 10));
    });

    it('is not due on days between weekly repeats', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-21', 10);
        const executedAt = at('2026-09-28', 10, 0);

        now('2026-10-02', 18);
        expect(isRepeatDue(scheduledAt, 'WEEKLY', executedAt)).toBe(false);
    });
    it('keeps the wall-clock time when the timezone moves its clock forward', async () => {
        vi.resetModules();
        vi.stubEnv('TIMEZONE', 'America/New_York');
        try {
            const { getNextRepeatAt: next } = await import('modules/broadcasts/broadcasts.schedule');
            const before = new Date('2026-03-07T08:00:00.000Z');
            expect(next(before, 'DAILY', before).toISOString()).toBe('2026-03-08T07:00:00.000Z');
        } finally {
            vi.unstubAllEnvs();
            vi.resetModules();
        }
    });
});
