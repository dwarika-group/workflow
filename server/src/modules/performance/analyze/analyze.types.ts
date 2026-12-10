import type { score } from '../performance.service';

export type { EmployeeParam, QueryRange } from './analyze.validation';

export type AnalyzeResult = Awaited<ReturnType<typeof score>>;
