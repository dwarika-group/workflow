import type { PinMetadata } from 'services/PinService';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';

export const OFFLINE_LOCK_OPTIONS = [
    { value: 'disabled', label: 'Disabled' },
    { value: 'idle', label: 'When Idle' },
    { value: '0', label: 'When Offline' },
    { value: '10', label: 'Offline + 10m' },
    { value: '40', label: 'Offline + 40m' },
] as const;
export type OfflineLock = (typeof OFFLINE_LOCK_OPTIONS)[number]['value'];
export const DEFAULT_OFFLINE_LOCK: OfflineLock = '10';

export function readOfflineLock(value: string): OfflineLock {
    return OFFLINE_LOCK_OPTIONS.find((option) => option.value === value)?.value ?? DEFAULT_OFFLINE_LOCK;
}

export function getOfflineSince(activity: EmployeeActivity | undefined, now: number): number {
    if (!activity || activity.expires_at === null || !Number.isFinite(activity.expires_at)) return now;
    const offlineAt = activity.expires_at * 1000 + (activity.status === 'ONLINE' ? 10 * 60_000 : 0);
    return Math.min(now, offlineAt);
}

export interface PinUnlockReceipt {
    employee_id: string;
    locked_at: string;
    entered_at: number;
}

export function readPinReceipt(raw: string): PinUnlockReceipt | null {
    try {
        const value: unknown = JSON.parse(raw);
        if (!value || typeof value !== 'object') return null;
        const record = value as Partial<PinUnlockReceipt> & { pin_updated_at?: string };
        const lockedAt = record.locked_at ?? record.pin_updated_at;
        return typeof record.employee_id === 'string' &&
            typeof lockedAt === 'string' &&
            typeof record.entered_at === 'number' &&
            Number.isFinite(record.entered_at) &&
            record.entered_at > 0
            ? { employee_id: record.employee_id, locked_at: lockedAt, entered_at: record.entered_at }
            : null;
    } catch {
        return null;
    }
}

export function hasPinUnlock(
    metadata: PinMetadata,
    employeeId: string,
    receipt: PinUnlockReceipt | null,
    now: number,
): boolean {
    return (
        !!receipt &&
        !!metadata.locked_at &&
        receipt.employee_id === employeeId &&
        receipt.locked_at === metadata.locked_at &&
        receipt.entered_at <= now
    );
}
