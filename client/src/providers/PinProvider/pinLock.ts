import type { PinMetadata } from 'services/PinService';

export interface PinUnlockReceipt {
    employee_id: string;
    pin_updated_at: string;
    entered_at: number;
}

export function readPinReceipt(raw: string): PinUnlockReceipt | null {
    try {
        const value: unknown = JSON.parse(raw);
        if (!value || typeof value !== 'object') return null;
        const record = value as Partial<PinUnlockReceipt>;
        return typeof record.employee_id === 'string' &&
            typeof record.pin_updated_at === 'string' &&
            typeof record.entered_at === 'number' &&
            Number.isFinite(record.entered_at) &&
            record.entered_at > 0
            ? (record as PinUnlockReceipt)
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
        !!metadata.pin_updated_at &&
        receipt.employee_id === employeeId &&
        receipt.pin_updated_at === metadata.pin_updated_at &&
        receipt.entered_at <= now
    );
}
