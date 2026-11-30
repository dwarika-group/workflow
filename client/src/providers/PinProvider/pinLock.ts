import type { PinMetadata } from 'services/PinService';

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
        metadata.pin_enabled &&
        !!metadata.locked_at &&
        receipt.employee_id === employeeId &&
        receipt.locked_at === metadata.locked_at &&
        receipt.entered_at <= now
    );
}
