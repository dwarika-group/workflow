import { describe, expect, it } from 'vitest';
import dayjs, { getNextAvailableDate, getPlanningDateRange } from 'utils/dayjs';
import { searchKeywords } from 'utils/searchKeywords';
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
