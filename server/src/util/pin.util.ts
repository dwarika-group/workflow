export interface PinMetadata {
    locked_at?: string;
}

export interface PinMetadataRow {
    pin_hash?: string | null;
    locked_at?: Date | null;
}

export const shapePinMetadata = ({ pin_hash, locked_at }: PinMetadataRow): PinMetadata =>
    pin_hash && locked_at ? { locked_at: locked_at.toISOString() } : {};
