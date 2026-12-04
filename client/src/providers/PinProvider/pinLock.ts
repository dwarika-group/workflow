import type { PinMetadata } from 'services/PinService';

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

export function autoLockDeadline(preference: OfflineLock, lastActivity: number): number | null {
    if (preference === 'disabled') return null;
    const minutes = preference === 'idle' ? 5 : 15 + Number(preference);
    return lastActivity + minutes * 60_000;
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
