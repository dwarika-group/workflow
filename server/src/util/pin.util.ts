export interface PinMetadata {
    pin_enabled: boolean;
    locked_at: string | null;
}

export interface PinMetadataRow {
    pin_hash?: string | null;
    locked_at?: Date | null;
}

export const shapePinMetadata = (employee: PinMetadataRow): PinMetadata => ({
    pin_enabled: Boolean(employee.pin_hash),
    locked_at: employee.locked_at?.toISOString() ?? null,
});
