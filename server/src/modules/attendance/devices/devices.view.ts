import type { DeviceRow } from './devices.model';

export const shapeDevice = (d: DeviceRow) => ({
    id: d.id,
    name: d.name,
    timezone: d.timezone,
    created_at: d.created_at,
});
