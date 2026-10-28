import type { DeviceSummary } from 'modules/attendance/records/records.types';

export type { EmployeeParam, QueryRange } from './analyze.validation';

export interface AnalyzeResult {
    employee_id: string;
    assignments: { assigned: number; completed: number; incomplete: number };
    deadlines: { assigned: number; completed: number; incomplete: number };
    attendance: DeviceSummary[];
}
