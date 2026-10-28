import { describe, expect, it } from 'vitest';
import { loadYearCalendar } from 'features/attendance/layout/Main/AttendanceCalendar.model';
import { buildDisplayRows } from 'features/attendance/layout/Main/AttendanceLayout.model';

type Source = Parameters<typeof loadYearCalendar>[1];
type ListName = 'holidays' | 'closures' | 'leaves';

function fakeSource(pages: Record<ListName, string[][]>) {
    const calls: { list: ListName; page: number; year: number }[] = [];
    const respond =
        (list: ListName) =>
        async ({ page, year }: { page: number; year: number }) => {
            calls.push({ list, page, year });
            const items = (pages[list][page - 1] ?? []).map((id) => ({ id }));
            return { [list]: items, pagination: { has_next: page < pages[list].length } };
        };
    const source = {
        getHolidays: respond('holidays'),
        getClosures: respond('closures'),
        getLeaves: respond('leaves'),
    } as unknown as Source;
    return { source, calls };
}

describe('loadYearCalendar', () => {
    it('loads every page of holidays, closures and leaves for the requested year', async () => {
        const { source, calls } = fakeSource({
            holidays: [['h1', 'h2'], ['h3']],
            closures: [['c1']],
            leaves: [['l1'], ['l2'], ['l3']],
        });
        const calendar = await loadYearCalendar(2025, source);

        expect(calendar.holidays.map((h) => h.id)).toEqual(['h1', 'h2', 'h3']);
        expect(calendar.closures.map((c) => c.id)).toEqual(['c1']);
        expect(calendar.leaves.map((l) => l.id)).toEqual(['l1', 'l2', 'l3']);
        expect(calls.every((c) => c.year === 2025)).toBe(true);
        expect(calls.filter((c) => c.list === 'holidays')).toHaveLength(2);
        expect(calls.filter((c) => c.list === 'leaves')).toHaveLength(3);
    });

    it('returns empty lists for a year with nothing in it', async () => {
        const { source } = fakeSource({ holidays: [[]], closures: [[]], leaves: [[]] });
        expect(await loadYearCalendar(2020, source)).toEqual({ holidays: [], closures: [], leaves: [] });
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
