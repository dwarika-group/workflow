import { describe, it, expect } from 'vitest';
import { deviceDescription, deviceStatusChip } from 'features/attendance/devices/series/Device/DeviceItem.model';
import { matchesDevice } from 'features/attendance/devices/deviceList.model';

describe('device card', () => {
    it('shows the country beside the time zone', () => {
        expect(deviceDescription('India', 'Asia/Kolkata')).toBe('India · Asia/Kolkata');
        expect(deviceDescription(undefined, 'Mars/Olympus')).toBe('Mars/Olympus');
        expect(deviceDescription(undefined, '')).toBe('—');
    });

    it('labels the status chip', () => {
        expect(deviceStatusChip('ENABLED')).toEqual({ label: 'Enabled' });
        expect(deviceStatusChip('DISABLED')).toEqual({ label: 'Disabled' });
    });

    it('matches the status in search', () => {
        const device = { id: 'd1', name: 'Gate', timezone: 'Asia/Kolkata', status: 'DISABLED' as const };
        expect(matchesDevice(device, ['disabled'])).toBe(true);
        expect(matchesDevice(device, ['enabled'])).toBe(false);
    });
});
