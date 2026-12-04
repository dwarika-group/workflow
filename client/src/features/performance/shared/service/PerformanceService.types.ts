export type RangeValue = 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';

export interface GetReportPayload {
    employeeId: string;
    range: RangeValue;
    date: string;
}

export interface TaskCheckpoints {
    completed: number;
    delayed: number;
    pending: number;
}

export type ReceivedTasks = TaskCheckpoints & { received: number };
export type DelegatedTasks = TaskCheckpoints & { delegated: number };

export interface PerformanceResult {
    employee_id: string;
    grade: string;
    received: ReceivedTasks & { score: number };
    delegated: DelegatedTasks & { score: number };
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

export type DisputeStatus = 'PENDING' | 'DELAYED';

export interface DisputeItem {
    id: string;
    name: string;
    serial_number: number | null;
    step_number: number | null;
    source: string;
    planned_at: string;
    status: DisputeStatus;
}
