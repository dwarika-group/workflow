import { describe, it, expect } from 'vitest';
import {
    getZonedMinutesSinceMidnight,
    isOfficeClosed,
    isOnLeave,
    nextAvailableForAll,
    zonedDateAtMinutes,
} from 'utils/officeCalendar';
import type { OfficeCalendarInput } from 'utils/officeCalendar';

const emptyCalendar: OfficeCalendarInput = {
    closedWeekdays: new Set(),
    closedDates: new Set(),
    leaveDates: new Map(),
};

describe('getZonedMinutesSinceMidnight (Asia/Kolkata, UTC+5:30)', () => {
    it('converts a UTC instant to minutes since midnight in the configured zone', () => {
        expect(getZonedMinutesSinceMidnight(new Date('2026-01-04T06:00:00.000Z'))).toBe(11 * 60 + 30);
        expect(getZonedMinutesSinceMidnight(new Date('2026-01-04T18:30:00.000Z'))).toBe(0);
    });
});

describe('zonedDateAtMinutes (Asia/Kolkata, UTC+5:30)', () => {
    it('resolves zoned midnight of the given day to the correct UTC instant', () => {
        expect(zonedDateAtMinutes(new Date('2026-01-04T06:00:00.000Z'), 0).toISOString()).toBe(
            '2026-01-03T18:30:00.000Z',
        );
    });

    it('round-trips with getZonedMinutesSinceMidnight', () => {
        const original = new Date('2026-01-04T06:00:00.000Z');
        const minutes = getZonedMinutesSinceMidnight(original);
        expect(zonedDateAtMinutes(original, minutes).toISOString()).toBe(original.toISOString());
    });
});

describe('isOfficeClosed', () => {
    it('is closed on a configured closed weekday', () => {
        const naive = new Date('2026-01-04T06:00:00.000Z');
        const cal: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naive.getUTCDay()]) };
        expect(isOfficeClosed(cal, naive)).toBe(true);
    });

    it('is closed on a specific closed date regardless of weekday', () => {
        const naive = new Date('2026-01-05T06:00:00.000Z');
        const cal: OfficeCalendarInput = { ...emptyCalendar, closedDates: new Set(['2026-01-05']) };
        expect(isOfficeClosed(cal, naive)).toBe(true);
    });

    it('is open when neither the weekday nor the date is closed', () => {
        const naive = new Date('2026-01-05T06:00:00.000Z');
        expect(isOfficeClosed(emptyCalendar, naive)).toBe(false);
    });

    it('checks the IST calendar date of the instant, not its UTC calendar date', () => {
        const cal: OfficeCalendarInput = { ...emptyCalendar, closedDates: new Set(['2026-10-02']) };

        expect(isOfficeClosed(cal, new Date('2026-10-02T19:00:00.000Z'))).toBe(false);

        expect(isOfficeClosed(cal, new Date('2026-10-02T04:30:00.000Z'))).toBe(true);
    });
});

describe('isOnLeave', () => {
    it('reports an employee on leave for their leave date only', () => {
        const cal: OfficeCalendarInput = {
            ...emptyCalendar,
            leaveDates: new Map([['2026-01-05', new Set(['emp-1'])]]),
        };
        expect(isOnLeave(cal, 'emp-1', new Date('2026-01-05T06:00:00.000Z'))).toBe(true);
        expect(isOnLeave(cal, 'emp-2', new Date('2026-01-05T06:00:00.000Z'))).toBe(false);
        expect(isOnLeave(cal, 'emp-1', new Date('2026-01-06T06:00:00.000Z'))).toBe(false);
    });
});

describe('nextAvailableForAll', () => {
    it('skips forward past a closed weekday to the next open, all-available day', () => {
        const naive = new Date('2026-01-04T06:00:00.000Z');
        const cal: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naive.getUTCDay()]) };
        const result = nextAvailableForAll(cal, naive, []);
        const expected = new Date(naive);
        expected.setUTCDate(expected.getUTCDate() + 1);
        expect(result?.toISOString()).toBe(expected.toISOString());
    });

    it('skips forward while any of the doers is on leave', () => {
        const naive = new Date('2026-01-05T06:00:00.000Z');
        const cal: OfficeCalendarInput = {
            ...emptyCalendar,
            leaveDates: new Map([['2026-01-05', new Set(['emp-1'])]]),
        };
        const result = nextAvailableForAll(cal, naive, ['emp-1', 'emp-2']);
        const expected = new Date(naive);
        expected.setUTCDate(expected.getUTCDate() + 1);
        expect(result?.toISOString()).toBe(expected.toISOString());
    });

    it('returns the same day immediately when nothing blocks it', () => {
        const naive = new Date('2026-01-05T06:00:00.000Z');
        expect(nextAvailableForAll(emptyCalendar, naive, ['emp-1'])?.toISOString()).toBe(naive.toISOString());
    });

    it('skips a closed IST calendar date and lands on the next real one, not one day too far', () => {
        const cal: OfficeCalendarInput = { ...emptyCalendar, closedDates: new Set(['2026-10-02']) };
        const naive = new Date('2026-10-02T04:30:00.000Z');
        const result = nextAvailableForAll(cal, naive, []);
        expect(result?.toISOString()).toBe('2026-10-03T04:30:00.000Z');
    });
});
