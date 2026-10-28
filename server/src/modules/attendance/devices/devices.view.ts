import type { DeviceRow } from './devices.model';

export const shapeDevice = (d: DeviceRow) => ({
    id: d.id,
    name: d.name,
    timezone: d.timezone,
    serial_number: d.serial_number,
    mac_address: d.mac_address,
    wifi_ssid: d.wifi_ssid,
    wifi_password: d.wifi_password,
    created_at: d.created_at,
});
