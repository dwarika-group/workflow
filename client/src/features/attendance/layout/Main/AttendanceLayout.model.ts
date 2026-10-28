import DatasetIcon from '@mui/icons-material/DatasetTwoTone';
import FlightIcon from '@mui/icons-material/FlightTwoTone';
import RouterIcon from '@mui/icons-material/RouterTwoTone';
import dayjs from 'utils/dayjs';
import type { LeaveItem, ClosureItem, HolidayItem, WeekItem } from 'features/timetables/shared';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import type { AttendanceDayRow } from 'features/attendance/shared/service/AttendanceService';
import type { AttendanceDisplayRow } from 'features/attendance/records/series/AttendanceItem.types';
import { PUNCH_COLS, getSpecialTooltip } from 'features/attendance/records/series/AttendanceItem.model';

export const BMP_URLS = import.meta.glob('../../shared/assets/bmp/*.bmp', {
    query: '?url',
    import: 'default',
    eager: true,
}) as Record<string, string>;

export const CHUNK_SIZE = 300;

export const toLeaveFormData = (leave: LeaveItem): LeaveFormData => ({
    employee_id: leave.employee_id,
    note: leave.note,
    rows: [{ date: leave.date, status: leave.status }],
});

export const TABS = [
    { id: 'RECORDS', label: 'Records', icon: DatasetIcon },
    { id: 'LEAVES', label: 'Leaves', icon: FlightIcon },
    { id: 'DEVICES', label: 'Devices', icon: RouterIcon },
] as const;

export async function waitOutMinDuration(startedAt: number, minMs: number): Promise<void> {
    const remaining = minMs - (Date.now() - startedAt);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
}

export function buildDisplayRows(
    rows: AttendanceDayRow[],
    leaves: LeaveItem[],
    closures: ClosureItem[],
    holidays: HolidayItem[],
    weeks: WeekItem[],
    employeeId: string,
    month: number,
    year: number,
    calendarReady = true,
): AttendanceDisplayRow[] {
    const monthStart = dayjs(`${year}-${String(month).padStart(2, '0')}-01`);
    const daysInMonth = monthStart.daysInMonth();
    const startStr = monthStart.format('YYYY-MM-DD');
    const endStr = monthStart.endOf('month').format('YYYY-MM-DD');
    const inMonth = (date: string) => date >= startStr && date <= endStr;

    const specialByDate = new Map<string, AttendanceDisplayRow['special']>();
    const punchesByDate = new Map<string, AttendanceDayRow['punches']>();

    for (const w of weeks) {
        if (w.status === 'OPEN') continue;
        for (let i = 0; i < daysInMonth; i++) {
            const date = monthStart.add(i, 'day');
            if (date.day() !== w.day) continue;
            specialByDate.set(date.format('YYYY-MM-DD'), { kind: 'week', ...w });
        }
    }

    for (const h of holidays) {
        if (h.status === 'OPEN' || !inMonth(h.date)) continue;
        specialByDate.set(h.date, { kind: 'holiday', ...h });
    }

    for (const c of closures) {
        if (!inMonth(c.date)) continue;
        specialByDate.set(c.date, { kind: 'closure', ...c });
    }

    for (const l of leaves) {
        if (l.employee_id !== employeeId || !inMonth(l.date)) continue;
        specialByDate.set(l.date, { kind: 'leave', ...l });
    }

    for (const r of rows) {
        punchesByDate.set(r.date, r.punches);
    }

    const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');

    const result: AttendanceDisplayRow[] = [];
    for (let i = 0; i < daysInMonth; i++) {
        const date = monthStart.add(i, 'day').format('YYYY-MM-DD');
        const punches = punchesByDate.get(date) ?? [];
        let special = specialByDate.get(date) ?? null;
        if (calendarReady && !special && punches.length === 0 && date <= yesterday) {
            special = {
                kind: 'leave',
                id: `absent-${date}`,
                date,
                status: 'LEAVE',
                note: 'Absent',
                employee_id: employeeId,
            };
        }
        result.push({ date, punches, special });
    }
    return result;
}

const csvCell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

export function buildAttendanceCsv(displayRows: AttendanceDisplayRow[]): string {
    const lines: string[][] = [['Date', 'IN 1', 'OUT 1', 'IN 2', 'OUT 2', 'Remark']];
    for (const { date, punches, special } of displayRows) {
        const text = special ? getSpecialTooltip(special) : '';
        lines.push(
            punches.length > 0
                ? [date, ...Array.from({ length: PUNCH_COLS }, (_, i) => punches[i]?.time ?? ''), text]
                : [date, text, '', '', '', ''],
        );
    }
    return lines.map((cells) => cells.map(csvCell).join(',')).join('\n');
}

export interface AttendanceSummary {
    attended: number;
    officeDays: number;
    halfLeaveCount: number;
    fullLeaveCount: number;
    halfClosedCount: number;
    fullClosedCount: number;
    onDutyCount: number;
}

export function summarizeAttendance(displayRows: AttendanceDisplayRow[]): AttendanceSummary {
    let attended = 0;
    let halfLeaveCount = 0;
    let fullLeaveCount = 0;
    let halfClosedCount = 0;
    let fullClosedCount = 0;
    let onDutyCount = 0;

    for (const row of displayRows) {
        if (row.punches.length > 0) attended++;
        if (!row.special) continue;
        if (row.special.kind === 'leave') {
            if (row.special.status === 'LEAVE') fullLeaveCount++;
            else if (row.special.status === 'HALF_DAY') halfLeaveCount++;
            else onDutyCount++;
        } else if (row.special.status === 'CLOSED') {
            fullClosedCount++;
        } else {
            halfClosedCount++;
        }
    }

    const officeDays = displayRows.length - fullClosedCount;

    return { attended, officeDays, halfLeaveCount, fullLeaveCount, halfClosedCount, fullClosedCount, onDutyCount };
}
