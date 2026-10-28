import { REDIS_TTL } from 'config/cache.config';

export const ATTENDANCE_SUMMARY_KEY = (employeeId: string, from: string, to: string, deviceId?: string): string =>
    `attendance:summary:${employeeId}:${from}:${to}${deviceId ? `:${deviceId}` : ''}`;
export const ATTENDANCE_SUMMARY_PATTERN = (employeeId: string): string => `attendance:summary:${employeeId}:*`;
export const ATTENDANCE_SUMMARY_ALL_PATTERN = 'attendance:summary:*';
export const ATTENDANCE_RANGE_KEY = (employeeId: string, from: Date, to: Date): string =>
    `attendance:range:${employeeId}:${from}:${to}`;
export const ATTENDANCE_RANGE_PATTERN = (employeeId: string): string => `attendance:range:${employeeId}:*`;
export const ATTENDANCE_RANGE_ALL_PATTERN = 'attendance:range:*';
export { REDIS_TTL };

export const KMEANS_AVG_K = 2;

export const LIST_SELECT = {
    id: true,
    employee_id: true,
    device_id: true,
    status: true,
    checked_at: true,
    created_at: true,
};

export const LIST_SELECT_WITH_DEVICE = {
    ...LIST_SELECT,
    device: { select: { id: true, name: true, mac_address: true } },
};
