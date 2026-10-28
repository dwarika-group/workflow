export type RangeValue = 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'ANNUALLY';

export interface GetReportPayload {
    employeeId: string;
    range: RangeValue;
    date: string;
}

export interface PerformanceResult {
    employee_id: string;
    kraAssigned: number;
    kpiDone: number;
    kraDone: number;
    kpiBeforeTime: number;
    score1: number;
    score2: number;
    startDate: string;
    endDate: string;
    attendance: AttendanceDeviceSummary[];
}

export interface PeriodPoint {
    label: string;
    assigned: number;
    completed: number;
    completedBeforeTime: number;
    score1: number;
    score2: number;
}

export interface PerformanceHistory {
    points: PeriodPoint[];
    grade: string;
}

export interface AttendanceSummary {
    avgCheckInTime: string;
    avgCheckOutTime: string;
    avgOfficeDuration: number;
    avgOooDuration: number;
}

export interface AttendanceDeviceSummary {
    id: string;
    name: string;
    location: string | null;
    summary: AttendanceSummary;
}

export interface DiscreditItem {
    id: string;
    employee_id: string;
    text: string;
    points: number;
    timestamp: string;
}

export type DetailStatus = 'PENDING' | 'DELAYED';

export interface DetailItem {
    id: string;
    name: string;
    source: string;
    planned_at: string;
    status: DetailStatus;
}
