import type { AttendanceSummary } from 'features/attendance/layout/Main/AttendanceLayout.model';

export interface AttendanceSummaryCardProps {
    summary: AttendanceSummary;
    index?: number;
}
