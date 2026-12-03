import { describe, it, expect } from 'vitest';
import { previewOfficeDayCascade } from 'features/timetables/shared/utility/officeDayCascade';
import type { ClosureItem, DayStatus, LeaveItem } from 'features/timetables/shared/utility/types';

const today = '2026-11-09';
const leave = (id: string, date: string, status: LeaveItem['status']) => ({ id, date, status }) as LeaveItem;
const closure = (id: string, date: string, status: ClosureItem['status']) =>
    ({ id, date, status, employee_id: 'employee', note: '' }) as ClosureItem;
const onDates =
    (status: DayStatus, ...dates: string[]) =>
    (date: string) =>
        dates.includes(date) ? status : undefined;

describe('what a closed or half day does to leaves', () => {
    const leaves = [
        leave('full', '2026-11-10', 'LEAVE'),
        leave('half', '2026-11-10', 'HALF_DAY'),
        leave('duty', '2026-11-10', 'ON_DUTY'),
        leave('other-day', '2026-11-11', 'LEAVE'),
    ];

    it('removes leave and half days when the office closes, and keeps on duty', () => {
        const result = previewOfficeDayCascade({ leaves, closures: [] }, onDates('CLOSED', '2026-11-10'), today);
        expect(result.purgedLeaves.map((l) => l.id)).toEqual(['full', 'half']);
        expect(result.convertedLeaves).toEqual([]);
    });

    it('turns a full leave into a half day and removes half days on an office half day', () => {
        const result = previewOfficeDayCascade({ leaves, closures: [] }, onDates('HALF_DAY', '2026-11-10'), today);
        expect(result.purgedLeaves.map((l) => l.id)).toEqual(['half']);
        expect(result.convertedLeaves).toEqual([{ before: leaves[0], after: { ...leaves[0], status: 'HALF_DAY' } }]);
    });

    it('changes nothing when the day opens', () => {
        expect(previewOfficeDayCascade({ leaves, closures: [] }, onDates('OPEN', '2026-11-10'), today)).toEqual({
            purgedLeaves: [],
            convertedLeaves: [],
            purgedClosures: [],
        });
    });

    it('leaves past days alone and treats today as affected', () => {
        const dated = [leave('past', '2026-11-08', 'LEAVE'), leave('now', today, 'LEAVE')];
        const result = previewOfficeDayCascade(
            { leaves: dated, closures: [] },
            onDates('CLOSED', '2026-11-08', today),
            today,
        );
        expect(result.purgedLeaves.map((l) => l.id)).toEqual(['now']);
    });
});

describe('what a closed or half day does to closures', () => {
    const closures = [closure('closed', '2026-11-10', 'CLOSED'), closure('half', '2026-11-10', 'HALF_DAY')];

    it('removes every closure on a closed day', () => {
        const result = previewOfficeDayCascade({ leaves: [], closures }, onDates('CLOSED', '2026-11-10'), today);
        expect(result.purgedClosures.map((c) => c.id)).toEqual(['closed', 'half']);
    });

    it('removes only half day closures on a half day', () => {
        const result = previewOfficeDayCascade({ leaves: [], closures }, onDates('HALF_DAY', '2026-11-10'), today);
        expect(result.purgedClosures.map((c) => c.id)).toEqual(['half']);
    });
});

describe('records still waiting to be saved', () => {
    it('are not touched because the server has no such record yet', () => {
        const result = previewOfficeDayCascade(
            {
                leaves: [leave('temp_leave_1', '2026-11-10', 'LEAVE')],
                closures: [closure('temp_closure_1', '2026-11-10', 'HALF_DAY')],
            },
            onDates('CLOSED', '2026-11-10'),
            today,
        );
        expect(result).toEqual({ purgedLeaves: [], convertedLeaves: [], purgedClosures: [] });
    });
});
