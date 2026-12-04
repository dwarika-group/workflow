import { describe, it, expect } from 'vitest';
import {
    buildDisplayRows,
    buildAttendanceCsv,
    summarizeAttendance,
} from 'features/attendance/layout/Main/AttendanceLayout.model';
import { getSpecialColor, getSpecialTooltip } from 'features/attendance/records/series/AttendanceItem.model';
import type {
    AttendanceDisplayRow,
    AttendanceSpecialStatus,
} from 'features/attendance/records/series/AttendanceItem.types';
import type { AttendanceDayRow } from 'features/attendance/shared/service/AttendanceService';
import type { ClosureItem, HolidayItem, LeaveItem, WeekItem } from 'features/timetables/shared';

const EMP = 'emp-1';

const leave = (over: Partial<LeaveItem> & Pick<LeaveItem, 'id' | 'date'>): LeaveItem => ({
    note: 'a leave',
    status: 'LEAVE',
    employee_id: EMP,
    ...over,
});

describe('getSpecialTooltip', () => {
    const tip = (special: AttendanceSpecialStatus) => getSpecialTooltip(special);

    it('joins the status label and the reason the user typed', () => {
        expect(tip({ kind: 'leave', ...leave({ id: 'l', date: '2026-09-01', note: 'Family emergency' }) })).toBe(
            'Leave: Family emergency',
        );
        expect(
            tip({ kind: 'leave', ...leave({ id: 'l', date: '2026-09-01', status: 'HALF_DAY', note: 'Doctor' }) }),
        ).toBe('Half Day: Doctor');
        expect(
            tip({
                kind: 'closure',
                id: 'c',
                employee_id: 'employee',
                date: '2026-09-01',
                status: 'CLOSED',
                note: 'Maintenance',
            }),
        ).toBe('Closed: Maintenance');
    });

    it("uses a holiday's name as its reason", () => {
        expect(tip({ kind: 'holiday', id: 'h', date: '2026-01-01', status: 'CLOSED', name: 'New Year' })).toBe(
            'Closed: New Year',
        );
    });

    it('uses the weekday as the reason for weekly closures and half-days', () => {
        expect(tip({ kind: 'week', id: 'w', day: 0, status: 'CLOSED' })).toBe('Closed: Sunday');
        expect(tip({ kind: 'week', id: 'w', day: 6, status: 'HALF_DAY' })).toBe('Half Day: Saturday');
    });

    it('shows the status alone when a leave has no note', () => {
        expect(tip({ kind: 'leave', ...leave({ id: 'l', date: '2026-09-01', status: 'HALF_DAY', note: '' }) })).toBe(
            'Half Day',
        );
    });
});

describe('buildDisplayRows', () => {
    it('has a card for every date of the month even when nothing was sent for it', () => {
        const future = buildDisplayRows([], [], [], [], [], EMP, 3, 2099);
        expect(future).toHaveLength(31);
        expect(future[0]).toEqual({ date: '2099-03-01', punches: [], special: null });
        expect(future.every((r) => r.special === null && r.punches.length === 0)).toBe(true);

        const past = buildDisplayRows([], [], [], [], [], EMP, 2, 2020);
        expect(past.map((r) => r.date)).toEqual(
            Array.from({ length: 29 }, (_, i) => `2020-02-${String(i + 1).padStart(2, '0')}`),
        );
        expect(past.every((r) => r.special?.kind === 'leave' && r.special.id.startsWith('absent-'))).toBe(true);
    });

    it('applies the most specific status per date, keeps punches alongside it, and ignores other months', () => {
        const rows: AttendanceDayRow[] = [
            { date: '2020-01-31', punches: [{ status: 'IN', time: '09:00' }] },
            { date: '2020-02-10', punches: [{ status: 'IN', time: '09:00' }] },
            { date: '2020-02-23', punches: [{ status: 'IN', time: '10:00' }] },
        ];
        const leaves = [
            leave({ id: 'l1', date: '2020-02-12' }),
            leave({ id: 'l-other', date: '2020-02-13', employee_id: 'someone-else' }),
        ];
        const closures: ClosureItem[] = [
            { id: 'c1', employee_id: 'employee', date: '2020-02-12', status: 'CLOSED', note: 'loses to the leave' },
            { id: 'c2', employee_id: 'employee', date: '2020-02-14', status: 'HALF_DAY', note: 'beats the holiday' },
        ];
        const holidays: HolidayItem[] = [
            { id: 'h1', date: '2020-02-14', status: 'CLOSED', name: 'loses to the closure' },
            { id: 'h2', date: '2020-02-15', status: 'CLOSED', name: 'Holiday' },
            { id: 'h-open', date: '2020-02-17', status: 'OPEN', name: 'OPEN is not a status' },
        ];
        const weeks: WeekItem[] = [
            { id: 'w-sun', day: 0, status: 'CLOSED' },
            { id: 'w-wed', day: 3, status: 'OPEN' },
        ];

        const result = buildDisplayRows(rows, leaves, closures, holidays, weeks, EMP, 2, 2020);
        const by = Object.fromEntries(result.map((r) => [r.date, r]));

        expect(result).toHaveLength(29);
        expect(by['2020-01-31']).toBeUndefined();
        expect(by['2020-02-10']).toEqual({ date: '2020-02-10', punches: rows[1]!.punches, special: null });
        expect(by['2020-02-12']!.special).toMatchObject({ kind: 'leave', id: 'l1' });
        expect(by['2020-02-13']!.special).toMatchObject({ kind: 'leave', id: 'absent-2020-02-13' });
        expect(by['2020-02-14']!.special).toMatchObject({ kind: 'closure', id: 'c2' });
        expect(by['2020-02-15']!.special).toMatchObject({ kind: 'holiday', id: 'h2' });
        expect(by['2020-02-17']!.special).toMatchObject({ kind: 'leave', id: 'absent-2020-02-17' });
        expect(by['2020-02-05']!.special).toMatchObject({ kind: 'leave', id: 'absent-2020-02-05' });
        expect([2, 9, 16, 23].map((d) => by[`2020-02-${String(d).padStart(2, '0')}`]!.special?.kind)).toEqual([
            'week',
            'week',
            'week',
            'week',
        ]);
        expect(by['2020-02-23']!.punches).toHaveLength(1);
    });
});

describe('buildAttendanceCsv', () => {
    const punch = (status: 'IN' | 'OUT', time: string) => ({ status, time });
    const row = (
        date: string,
        punches: AttendanceDisplayRow['punches'],
        special: AttendanceSpecialStatus | null,
    ): AttendanceDisplayRow => ({ date, punches, special });

    it('puts the remark in the second column for every date, alongside any punches', () => {
        const csv = buildAttendanceCsv([
            row(
                '2026-09-01',
                [punch('IN', '09:00'), punch('OUT', '13:00'), punch('IN', '14:00'), punch('OUT', '18:00')],
                null,
            ),
            row('2026-09-02', [], {
                kind: 'leave',
                ...leave({ id: 'l', date: '2026-09-02', note: 'Family emergency, back soon' }),
            }),
            row('2026-09-03', [punch('IN', '09:00')], {
                kind: 'closure',
                id: 'c',
                employee_id: 'employee',
                date: '2026-09-03',
                status: 'CLOSED',
                note: 'He said "ok"',
            }),
            row('2026-09-04', [], null),
            row('2026-09-05', [punch('IN', '09:00')], { kind: 'week', id: 'w1', day: 6, status: 'HALF_DAY' }),
            row('2026-09-06', [], { kind: 'week', id: 'w2', day: 0, status: 'CLOSED' }),
        ]);

        expect(csv.split('\n')).toEqual([
            'Date,Remark,Check IN 1,Check OUT 1,Check IN 2,Check OUT 2',
            '2026-09-01,,09:00,13:00,14:00,18:00',
            '2026-09-02,"Leave: Family emergency, back soon",,,,',
            '2026-09-03,"Closed: He said ""ok""",09:00,,,',
            '2026-09-04,,,,,',
            '2026-09-05,Half Day: Saturday,09:00,,,',
            '2026-09-06,Closed: Sunday,,,,',
        ]);
    });

    it('quotes a note that contains a line break so it stays inside one cell', () => {
        const csv = buildAttendanceCsv([
            row('2026-09-02', [], {
                kind: 'leave',
                ...leave({ id: 'l', date: '2026-09-02', note: 'line one\nline two' }),
            }),
        ]);

        expect(csv).toBe(
            'Date,Remark,Check IN 1,Check OUT 1,Check IN 2,Check OUT 2\n2026-09-02,"Leave: line one\nline two",,,,',
        );
    });
});

describe('summarizeAttendance', () => {
    const colorCounts = (rows: AttendanceDisplayRow[]) => {
        const counts = { success: 0, info: 0, error: 0, warning: 0, 'text.disabled': 0 };
        for (const r of rows) if (r.special) counts[getSpecialColor(r.special)]++;
        return counts;
    };

    it.each([
        ['a month still ahead', 3, 2099],
        ['a month long past, where unexplained absences also count', 2, 2020],
    ])('matches the calendar colors for %s', (_label, month, year) => {
        const d = (day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const punched = (day: number): AttendanceDayRow => ({
            date: d(day),
            punches: [{ status: 'IN', time: '09:00' }],
        });

        const rows = buildDisplayRows(
            [punched(3), punched(4), punched(9)],
            [
                leave({ id: 'l-full', date: d(5) }),
                leave({ id: 'l-half', date: d(6), status: 'HALF_DAY' }),
                leave({ id: 'l-duty', date: d(7), status: 'ON_DUTY' }),
            ],
            [
                { id: 'c-full', employee_id: 'employee', date: d(10), status: 'CLOSED', note: 'closed' },
                { id: 'c-half', employee_id: 'employee', date: d(11), status: 'HALF_DAY', note: 'half' },
            ],
            [
                { id: 'h-full', date: d(9), status: 'CLOSED', name: 'worked on a holiday' },
                { id: 'h-half', date: d(13), status: 'HALF_DAY', name: 'half holiday' },
            ],
            [
                { id: 'w-sun', day: 0, status: 'CLOSED' },
                { id: 'w-thu', day: 4, status: 'HALF_DAY' },
            ],
            EMP,
            month,
            year,
        );

        const summary = summarizeAttendance(rows);
        const byColor = colorCounts(rows);

        expect(byColor.error).toBeGreaterThan(0);
        expect(byColor.info).toBeGreaterThan(0);
        expect(summary).toEqual({
            attended: 3,
            officeDays: rows.length - byColor.error,
            fullClosedCount: byColor.error,
            halfClosedCount: byColor.info,
            fullLeaveCount: byColor.warning,
            halfLeaveCount: byColor.success,
            onDutyCount: byColor['text.disabled'],
        });
    });

    it("counts the whole month's closures, not just the days gone so far", () => {
        const rows = buildDisplayRows(
            [],
            [],
            [],
            [
                { id: 'gandhi', date: '2026-10-02', status: 'CLOSED', name: 'Gandhi Jayanti' },
                { id: 'dussehra', date: '2026-10-20', status: 'CLOSED', name: 'Dussehra' },
            ],
            [
                { id: 'w-sun', day: 0, status: 'CLOSED' },
                { id: 'w-sat', day: 6, status: 'CLOSED' },
                { id: 'w-thu', day: 4, status: 'HALF_DAY' },
            ],
            EMP,
            10,
            2026,
        );

        expect(summarizeAttendance(rows)).toMatchObject({
            fullClosedCount: 11,
            halfClosedCount: 5,
            officeDays: 20,
        });
    });
});
