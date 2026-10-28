import type { AttendancePunch } from 'features/attendance/shared/service/AttendanceService';
import type { LeaveItem, ClosureItem, HolidayItem, WeekItem } from 'features/timetables/shared';

export type AttendanceSpecialStatus =
    | ({ kind: 'leave' } & LeaveItem)
    | ({ kind: 'closure' } & ClosureItem)
    | ({ kind: 'holiday' } & HolidayItem)
    | ({ kind: 'week' } & WeekItem);

export interface AttendanceDisplayRow {
    date: string;
    punches: AttendancePunch[];
    special: AttendanceSpecialStatus | null;
}

export interface AttendanceItemProps {
    row: AttendanceDisplayRow;
    index?: number;
}
