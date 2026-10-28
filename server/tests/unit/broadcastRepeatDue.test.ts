import { afterEach, describe, expect, it, vi } from 'vitest';
import { isRepeatDue } from 'modules/broadcasts/broadcasts.schedule';
import { zonedDateAtMinutes } from 'util/timezone.util';

const at = (day: string, hour: number, minute = 0) => zonedDateAtMinutes(`${day}T12:00:00Z`, hour * 60 + minute);
const now = (day: string, hour: number, minute = 0) => vi.setSystemTime(at(day, hour, minute));

afterEach(() => {
    vi.useRealTimers();
});

describe('isRepeatDue', () => {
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

    it('is not due on days between weekly repeats', () => {
        vi.useFakeTimers();
        const scheduledAt = at('2026-09-21', 10);
        const executedAt = at('2026-09-28', 10, 0);

        now('2026-10-02', 18);
        expect(isRepeatDue(scheduledAt, 'WEEKLY', executedAt)).toBe(false);
    });
});
