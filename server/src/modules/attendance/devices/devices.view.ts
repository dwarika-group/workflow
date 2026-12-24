import type { DeviceRow, ScreensaverRow } from './devices.model';

export const shapeDevice = (d: DeviceRow) => ({
    id: d.id,
    name: d.name,
    timezone: d.timezone,
    status: d.status,
    created_at: d.created_at,
});

export const shapeScreensaver = ({ id, name, data }: ScreensaverRow) => ({ id, name, data });
