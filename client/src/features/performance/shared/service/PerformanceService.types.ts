export type RangeValue = 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';

export interface GetReportPayload {
    employeeId: string;
    range: RangeValue;
    date: string;
}

export interface TaskCheckpoints {
    total: number;
    score: number;
    completed: number;
    delayed: number;
    pending: number;
}

export interface PerformanceResult {
    employee_id: string;
    grade: string;
    received: TaskCheckpoints;
    delegated: TaskCheckpoints;
    startDate: string;
    endDate: string;
    attendance: AttendanceDeviceSummary[];
}

export interface AttendanceSummary {
    avgCheckInTime: string;
    avgCheckOutTime: string;
    avgOfficeDuration: number;
    avgOooDuration: number;
}

export interface AttendanceDeviceSummary {
    name: string;
    score: number;
    summary: AttendanceSummary;
}

export interface DiscreditItem {
    id: string;
    deductor_id: string;
    deductee_id: string;
    text: string;
    points: number;
    timestamp: string;
}

export type DisputeStatus = 'PENDING' | 'DELAYED' | 'COMPLETED';

export interface DisputeItem {
    id: string;
    doer_id: string;
    name: string;
    serial_number: number | null;
    step_number: number | null;
    source: string;
    planned_at: string;
    status: DisputeStatus;
}
