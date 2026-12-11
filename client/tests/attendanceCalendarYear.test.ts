import { describe, expect, it } from 'vitest';
import { selectYearCalendar } from 'features/attendance/layout/Main/AttendanceCalendar.model';
import { buildDisplayRows } from 'features/attendance/layout/Main/AttendanceLayout.model';

describe('selectYearCalendar', () => {
    const holidays = [
        { id: 'h1', name: 'Holiday', status: 'CLOSED' as const, date: '2025-12-25' },
        { id: 'h2', name: 'Holiday', status: 'CLOSED' as const, date: '2026-12-25' },
    ];
    const closures = [
        { id: 'c1', employee_id: 'emp', note: 'Office closed', status: 'CLOSED' as const, date: '2026-01-01' },
    ];
    const leaves = [
        { id: 'l1', employee_id: 'emp', note: 'On leave', status: 'LEAVE' as const, date: '2025-01-01' },
        { id: 'l2', employee_id: 'emp', note: 'On leave', status: 'LEAVE' as const, date: '2026-01-01' },
    ];
    const registry = { holidays, closures, leaves };

    it('uses only the requested year from the shared calendar for current and historic reports', () => {
        expect(selectYearCalendar(2025, registry)).toEqual({
            holidays: [holidays[0]],
            closures: [],
            leaves: [leaves[0]],
        });
        expect(selectYearCalendar(2026, registry)).toEqual({ holidays: [holidays[1]], closures, leaves: [leaves[1]] });
    });

    it('returns empty lists for a year with nothing in it', () => {
        expect(selectYearCalendar(2020, registry)).toEqual({ holidays: [], closures: [], leaves: [] });
    });
});

describe('a report for an earlier year', () => {
    const noPunches: Parameters<typeof buildDisplayRows>[0] = [];
    const specials = (rows: ReturnType<typeof buildDisplayRows>) =>
        Object.fromEntries(rows.filter((r) => r.special).map((r) => [r.date, r.special!.kind]));

    it("marks no one absent while that year's calendar is still loading", () => {
        const rows = buildDisplayRows(noPunches, [], [], [], [], 'emp', 1, 2024, false);
        expect(rows).toHaveLength(31);
        expect(rows.every((r) => r.special === null)).toBe(true);
    });

    it('marks every uncovered past date absent once the calendar is complete', () => {
        const rows = buildDisplayRows(noPunches, [], [], [], [], 'emp', 1, 2024, true);
        expect(rows.every((r) => r.special?.kind === 'leave')).toBe(true);
    });

    it("shows that year's holidays, closures and leaves instead of absences", () => {
        const holiday = { id: 'h', date: '2024-01-26', status: 'CLOSED', name: 'Republic Day' };
        const closure = { id: 'c', date: '2024-01-10', status: 'CLOSED', note: 'Office shifting' };
        const leave = { id: 'l', date: '2024-01-05', status: 'LEAVE', note: 'Family emergency', employee_id: 'emp' };
        const rows = buildDisplayRows(
            noPunches,
            [leave] as never,
            [closure] as never,
            [holiday] as never,
            [],
            'emp',
            1,
            2024,
            true,
        );
        const found = specials(rows);

        expect(found['2024-01-26']).toBe('holiday');
        expect(found['2024-01-10']).toBe('closure');
        expect(found['2024-01-05']).toBe('leave');
        expect(rows.find((r) => r.date === '2024-01-05')!.special).toMatchObject({ note: 'Family emergency' });
        expect(rows.find((r) => r.date === '2024-01-06')!.special).toMatchObject({ note: 'Absent' });
    });
});
