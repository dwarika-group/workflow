import type { AttendanceStatus } from '@prisma/client';
import type { shapeAttendance } from './records.view';

export type { EmployeeParam } from 'modules/attendance/attendance.validation';
export type { ListQuery } from './records.validation';

export interface CreateEntry {
    employee_id: string;
    device_id: string;
    status: AttendanceStatus;
    checked_at: string;
}

export type ShapedAttendance = ReturnType<typeof shapeAttendance>;

export interface AttendanceRecordWithDevice extends ShapedAttendance {
    device: { id: string; name: string };
}

export interface DailySummary {
    avg_check_in_time: string;
    avg_check_out_time: string;
    avg_work_duration: number | null;
    avg_break_duration: number | null;
}

export interface ListAttendanceResult {
    device: {
        id: string;
        records: ShapedAttendance[];
        summary: DailySummary | null;
    };
}

export interface DeviceSummary {
    id: string;
    name: string;
    summary: DailySummary;
}

export interface SummarizeResult {
    devices: DeviceSummary[];
}
