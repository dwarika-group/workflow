import { describe, expect, it } from 'vitest';
import dayjs, { getNextAvailableDate, getPlanningDateRange } from 'utils/dayjs';
import { searchKeywords } from 'utils/searchKeywords';
import {
    exceedsRangeCapacity,
    getAvailableRangeDates,
    MAX_TIMETABLE_DATES,
} from 'features/timetables/shared/dialog/DateStatusRows/DateStatusRows.model';
import { matchesTimetableDate } from 'features/timetables/shared/utility/timetableSearch';
import { getVisibleWeekDays } from 'features/timetables/weeks/record/WeeksItemRecord.model';
import type { WeekSchedule } from 'features/timetables/shared/utility/types';

describe('default calendar date', () => {
    it('starts with today and skips unavailable dates through the next month', () => {
        const today = dayjs('2026-12-30');
        const { maxDate } = getPlanningDateRange(today);
        expect(getNextAvailableDate(today, maxDate, () => false)?.format('YYYY-MM-DD')).toBe('2026-12-30');
        expect(
            getNextAvailableDate(today, maxDate, (date) => date.isBefore(dayjs('2027-01-02'), 'day'))?.format(
                'YYYY-MM-DD',
            ),
        ).toBe('2027-01-02');
        expect(getNextAvailableDate(today, maxDate, () => true)).toBeNull();
    });
});

describe('leave and closure range selection', () => {
    const first = dayjs('2026-12-30');
    const last = dayjs('2027-01-03');
    const unavailable = new Set(['2026-12-31', '2027-01-01']);
    const isAvailable = (date: ReturnType<typeof dayjs>) => !unavailable.has(date.format('YYYY-MM-DD'));

    it('returns available dates in order across months even when the endpoints are picked in reverse', () => {
        expect(getAvailableRangeDates(last, first, isAvailable).map((date) => date.format('YYYY-MM-DD'))).toEqual([
            '2026-12-30',
            '2027-01-02',
            '2027-01-03',
        ]);
    });

    it('caps the batch at 30 available dates and accounts for dates already added', () => {
        const start = dayjs('2026-12-01');
        const availableDates = Array.from({ length: 35 }, (_, index) => start.add(index, 'day')).filter(
            (date) => date.date() !== 10,
        );
        const positions = new Map(availableDates.map((date, index) => [date.format('YYYY-MM-DD'), index]));

        expect(exceedsRangeCapacity(start, availableDates[29]!, positions, MAX_TIMETABLE_DATES)).toBe(false);
        expect(exceedsRangeCapacity(start, availableDates[30]!, positions, MAX_TIMETABLE_DATES)).toBe(true);
        expect(exceedsRangeCapacity(availableDates[29]!, start, positions, MAX_TIMETABLE_DATES - 1)).toBe(true);
    });

    it('accepts one available date and rejects a blocked endpoint', () => {
        expect(getAvailableRangeDates(first, first, isAvailable)).toEqual([first]);
        expect(getAvailableRangeDates(first, dayjs('2027-01-01'), isAvailable)).toEqual([]);
    });
});

describe('timetable search', () => {
    it.each(['half day thursday december 3', 'Thu Dec 3, 2026', '03/12/2026 engineer', '2026-12-03 office'])(
        'finds a dated entry by %s',
        (query) => {
            expect(
                matchesTimetableDate(
                    searchKeywords(query),
                    { date: '2026-12-03', status: 'HALF_DAY' },
                    'Office maintenance',
                    'Engineer',
                ),
            ).toBe(true);
        },
    );

    it('uses the visible week status and the numbered day', () => {
        const schedule: WeekSchedule = {
            0: 'CLOSED',
            1: 'OPEN',
            2: 'OPEN',
            3: 'OPEN',
            4: 'OPEN',
            5: 'OPEN',
            6: 'HALF_DAY',
        };
        expect(getVisibleWeekDays(schedule, 'day 1 close').map(({ key }) => key)).toEqual([0]);
        expect(getVisibleWeekDays(schedule, 'saturday half day').map(({ key }) => key)).toEqual([6]);
    });
});
