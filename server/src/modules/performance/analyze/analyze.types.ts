import type { scorePerformance } from '../performance.scoring';
import type { DeviceSummary } from 'modules/attendance/records/records.types';

export type { EmployeeParam, QueryRange } from './analyze.validation';

export interface AnalyzeResult extends ReturnType<typeof scorePerformance> {
    employee_id: string;
    attendance: DeviceSummary[];
}
