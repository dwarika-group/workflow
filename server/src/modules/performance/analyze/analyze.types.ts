import type { DeviceSummary } from 'modules/attendance/records/records.types';

export type { EmployeeParam, QueryRange } from './analyze.validation';

interface TaskCheckpoints {
    completed: number;
    delayed: number;
    pending: number;
}

export interface AnalyzeResult {
    employee_id: string;
    received: TaskCheckpoints & { received: number };
    delegated: TaskCheckpoints & { delegated: number };
    attendance: DeviceSummary[];
}
