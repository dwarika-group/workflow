import { REDIS_TTL } from 'config/cache.config';

export const ANALYZE_KEY = (employeeId: string, from: string, to: string): string =>
    `performance:analyze:${employeeId}:daily-attendance-grade:${from}:${to}`;
export const ANALYZE_ALL_PATTERN = 'performance:analyze:*';
export const ANALYZE_EMPLOYEE_PATTERN = (employeeId: string): string => `performance:analyze:${employeeId}:*`;

export { REDIS_TTL };
