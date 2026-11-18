export interface PinMetadata {
    pin_enabled: boolean;
    pin_updated_at: string | null;
}

export interface PinMetadataRow {
    pin_hash?: string | null;
    pin_updated_at?: Date | null;
}

export const shapePinMetadata = (employee: PinMetadataRow): PinMetadata => ({
    pin_enabled: Boolean(employee.pin_hash),
    pin_updated_at: employee.pin_updated_at?.toISOString() ?? null,
});
