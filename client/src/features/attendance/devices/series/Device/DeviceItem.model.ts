import type { AttendanceDeviceStatus } from 'features/attendance/shared/service/AttendanceService';
import { DEVICE_STATUS_OPTIONS } from 'features/attendance/devices/dialog/Device/DeviceDialog.model';

export const deviceDescription = (country: string | undefined, timezone: string): string =>
    [country, timezone].filter(Boolean).join(' · ') || '—';

export const deviceStatusChip = (status: AttendanceDeviceStatus): { label: string } => ({
    label: DEVICE_STATUS_OPTIONS.find(({ value }) => value === status)?.label ?? '—',
});
