import { describe, expect, it, vi } from 'vitest';
import dayjs, { getPlanningDateRange } from 'utils/dayjs';
import { MAX_REPEAT_START_DAY, isRepeatStartDisabled, repeatStartOrNull } from 'utils/repeatStart';

describe('repeat start days', () => {
    it('allows the 1st to the 28th of any month', () => {
        for (const day of [1, 15, 27, 28]) {
            expect(isRepeatStartDisabled(dayjs(`2026-10-${String(day).padStart(2, '0')}`))).toBe(false);
        }
        expect(MAX_REPEAT_START_DAY).toBe(28);
    });

    it('disables the 29th, 30th and 31st', () => {
        for (const day of [29, 30, 31]) {
            expect(isRepeatStartDisabled(dayjs(`2026-10-${day}`))).toBe(true);
        }
    });

    it('disables the 29th of February in a leap year', () => {
        expect(isRepeatStartDisabled(dayjs('2028-02-29'))).toBe(true);
        expect(isRepeatStartDisabled(dayjs('2028-02-28'))).toBe(false);
    });

    it('keeps an allowed date and clears a disabled one', () => {
        const allowed = dayjs('2026-10-12');
        expect(repeatStartOrNull(allowed)).toBe(allowed);
        expect(repeatStartOrNull(dayjs('2026-10-31'))).toBeNull();
        expect(repeatStartOrNull(null)).toBeNull();
    });
});

it('uses yesterday and the end of the second future month', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
        vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
        const { minDate, maxDate } = getPlanningDateRange();
        expect(minDate.format('YYYY-MM-DD')).toBe('2026-11-30');
        expect(maxDate.format('YYYY-MM-DD')).toBe('2027-02-28');
    } finally {
        vi.useRealTimers();
    }
});

it('unlocks the nearest earlier planning date when recent days are blocked', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
        vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
        const blocked = new Set(['2026-11-30', '2026-11-29']);
        const { minDate } = getPlanningDateRange((date) => blocked.has(date.format('YYYY-MM-DD')));
        expect(minDate.format('YYYY-MM-DD')).toBe('2026-11-28');
    } finally {
        vi.useRealTimers();
    }
});
