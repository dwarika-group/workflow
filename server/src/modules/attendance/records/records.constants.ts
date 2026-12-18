import { REDIS_TTL } from 'config/cache.config';

export const ATTENDANCE_RECORDS_LIST_KEY = (employeeId: string, from: string, to: string): string =>
    `v1:attendance:records:list:${employeeId}:${from}:${to}`;
export const ATTENDANCE_RECORD_ITEM_KEY = (id: string): string => `v1:attendance:records:item:${id}`;
export const ATTENDANCE_SUMMARY_KEY = (employeeId: string, from: string, to: string, deviceId?: string): string =>
    `v1:attendance:records:summary:${employeeId}:${from}:${to}:${deviceId ?? 'all'}`;
export const ATTENDANCE_RECORDS_LIST_PATTERN = (employeeId: string): string =>
    `v1:attendance:records:*:${employeeId}:*`;
export const ATTENDANCE_SUMMARY_PATTERN = (employeeId: string): string =>
    `v1:attendance:records:summary:${employeeId}:*`;
export const ATTENDANCE_RECORDS_ALL_PATTERN = 'v1:attendance:records:*';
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
