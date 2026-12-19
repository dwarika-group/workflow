import type { PinMetadata } from 'services/PinService';
import type { AuthAccount } from 'providers/AuthProvider/authAccount';

export const AutoLockMode = {
    DISABLED: 'DISABLED',
    IDLE: 'IDLE',
    OFFLINE: 'OFFLINE',
} as const;
export type AutoLockMode = (typeof AutoLockMode)[keyof typeof AutoLockMode];

export interface AutoLock {
    mode: AutoLockMode;
    ttl: number | null;
}

export const AUTO_LOCK_OPTIONS = [
    { id: 'disabled', label: 'Disabled', mode: AutoLockMode.DISABLED, ttl: null },
    { id: 'idle', label: 'When Idle', mode: AutoLockMode.IDLE, ttl: null },
    { id: 'offline', label: 'When Offline', mode: AutoLockMode.OFFLINE, ttl: null },
    { id: 'offline-15m', label: 'Offline + 15m', mode: AutoLockMode.OFFLINE, ttl: 900 },
    { id: 'offline-45m', label: 'Offline + 45m', mode: AutoLockMode.OFFLINE, ttl: 2700 },
] as const satisfies readonly (AutoLock & { id: string; label: string })[];

export const DEFAULT_AUTO_LOCK: AutoLock = AUTO_LOCK_OPTIONS[3];

const IDLE_LOCK_MS = 5 * 60_000;
const OFFLINE_AFTER_MS = 15 * 60_000;

export const sameAutoLock = (a: AutoLock, b: AutoLock) => a.mode === b.mode && a.ttl === b.ttl;

export function readAutoLock({ auto_lock_mode, auto_lock_ttl }: AuthAccount): AutoLock {
    return (
        AUTO_LOCK_OPTIONS.find((option) => option.mode === auto_lock_mode && option.ttl === auto_lock_ttl) ??
        DEFAULT_AUTO_LOCK
    );
}

export function autoLockDeadline({ mode, ttl }: AutoLock, lastActivity: number): number | null {
    if (mode === AutoLockMode.DISABLED) return null;
    if (mode === AutoLockMode.IDLE) return lastActivity + IDLE_LOCK_MS;
    return lastActivity + OFFLINE_AFTER_MS + (ttl ?? 0) * 1000;
}

export interface PinUnlockReceipt {
    employee_id: string;
    locked_at: number;
    entered_at: number;
}

export function readPinReceipt({ id, locked_at, entered_at }: AuthAccount): PinUnlockReceipt | null {
    return id && locked_at && entered_at ? { employee_id: id, locked_at, entered_at } : null;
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
        receipt.locked_at === Date.parse(metadata.locked_at) &&
        receipt.entered_at <= now
    );
}
