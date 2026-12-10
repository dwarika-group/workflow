import { REDIS_TTL } from 'config/cache.config';

export const ANALYZE_EMPLOYEE_REVISION = (employeeId: string) => `performance:analyze-employee:${employeeId}:revision`;
export const ANALYZE_KEY = (
    employeeId: string,
    from: string,
    to: string,
    employeeRevision: string,
    deviceRevision: string,
): string =>
    `performance:analyze:${employeeId}:daily-attendance-grade:${from}:${to}:${employeeRevision}:${deviceRevision}`;
export const ANALYZE_ALL_PATTERN = 'performance:analyze:*';

export { REDIS_TTL };
