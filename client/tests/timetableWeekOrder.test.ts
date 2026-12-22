import { describe, expect, it } from 'vitest';
import { getVisibleWeekDays, orderVisibleWeekDays } from 'features/timetables/weeks/record/WeeksItemRecord.model';
import type { WeekSchedule } from 'features/timetables/shared/utility/types';

const schedule = { 0: 'CLOSED', 1: 'OPEN', 2: 'OPEN', 3: 'OPEN', 4: 'OPEN', 5: 'OPEN', 6: 'CLOSED' } as WeekSchedule;
const keysOf = (days: { key: number }[]) => days.map(({ key }) => key);

describe('orderVisibleWeekDays', () => {
    it('keeps the same descending order on every render', () => {
        const first = keysOf(orderVisibleWeekDays(schedule, '', true));
        const second = keysOf(orderVisibleWeekDays(schedule, '', true));
        expect(first).toEqual([6, 5, 4, 3, 2, 1, 0]);
        expect(second).toEqual(first);
    });

    it('leaves the shared day list untouched', () => {
        orderVisibleWeekDays(schedule, '', true);
        expect(keysOf(getVisibleWeekDays(schedule, ''))).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(keysOf(orderVisibleWeekDays(schedule, '', false))).toEqual([0, 1, 2, 3, 4, 5, 6]);
    });
});
