import { describe, expect, it } from 'vitest';
import { inferAttendance } from 'modules/attendance/activity/activity.attendance';

const minutes = (hour: number, minute = 0) => (hour * 60 + minute) * 60_000;
const at = (clock: string) => {
    const [hour, minute] = clock.split(':').map(Number);
    return minutes(hour!, minute);
};

function punches(clocks: string[], breakDuration = 60) {
    const result = inferAttendance(
        {
            dateKey: '2026-12-01',
            scheduledStart: minutes(9),
            points: clocks.map((clock) => ({ id: clock, ts: at(clock) })),
        },
        8,
        breakDuration,
        2,
    );
    return result.winners?.map((punch) => punch.id);
}

describe('system attendance inference', () => {
    it('keeps an early check-in and late checkout without adding a break to regular activity', () => {
        expect(
            punches([
                '08:10',
                '09:10',
                '10:10',
                '11:10',
                '12:10',
                '13:10',
                '14:10',
                '15:10',
                '16:10',
                '17:10',
                '18:10',
            ]),
        ).toEqual(['08:10', '18:10']);
    });

    it('uses actual activity on both sides of a clear break', () => {
        expect(
            punches([
                '08:10',
                '09:00',
                '09:20',
                '10:30',
                '11:20',
                '11:45',
                '12:05',
                '13:05',
                '13:25',
                '13:45',
                '14:05',
                '15:00',
                '16:30',
                '17:40',
                '18:00',
            ]),
        ).toEqual(['08:10', '12:05', '13:05', '18:00']);
    });

    it('does not infer a break from a gap beside an early arrival or after the last work block', () => {
        expect(punches(['06:00', '09:00', '09:10', '10:00', '10:45', '11:30', '12:15', '13:00', '16:00'])).toEqual([
            '06:00',
            '16:00',
        ]);
    });

    it('records two punches when no break is configured or the workday is short', () => {
        expect(punches(['09:00', '10:00', '11:00', '14:00', '15:00', '17:00'], 0)).toEqual(['09:00', '17:00']);
        expect(punches(['08:30', '08:45', '10:00', '10:20'])).toEqual(['08:30', '10:20']);
    });
});
