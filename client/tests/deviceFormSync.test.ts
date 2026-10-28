import { describe, expect, it } from 'vitest';
import { deviceFormFromDevice, rebaseDeviceForm } from 'features/attendance/devices/dialog/Device/DeviceDialog.model';
import { createSourceTracker } from 'components/Dialog/ContentDialog/ContentDialog.model';
import countries from 'features/attendance/devices/dialog/Device/DeviceDialog.countries.json';

const sample = countries.find((c) => c.timezones.length > 0)!;
const timezone = sample.timezones[0]!.name;

const device = {
    id: 'd1',
    name: 'Front Gate',
    serial_number: 'SN-1',
    mac_address: 'AA:BB',
    wifi_ssid: 'Office',
    wifi_password: 'secret-pass',
    timezone,
};

describe('deviceFormFromDevice', () => {
    it('maps a device to the dialog form with the country resolved from the timezone', () => {
        expect(deviceFormFromDevice(device)).toEqual({
            deviceName: 'Front Gate',
            wifiSsid: 'Office',
            wifiPassword: 'secret-pass',
            country_code: sample.code,
        });
    });

    it('keeps the key order the dirty check serializes', () => {
        expect(Object.keys(deviceFormFromDevice(device))).toEqual([
            'deviceName',
            'wifiSsid',
            'wifiPassword',
            'country_code',
        ]);
    });

    it('falls back to an empty country for an unknown timezone', () => {
        expect(deviceFormFromDevice({ ...device, timezone: 'Mars/Olympus' }).country_code).toBe('');
    });

    it('ignores fields the form never shows when comparing sources', () => {
        const tracker = createSourceTracker(deviceFormFromDevice(device));
        const heartbeat = { ...device, created_at: '2026-01-01T00:00:00Z' };
        expect(tracker.observe(deviceFormFromDevice(heartbeat), true, () => true)).toEqual({ kind: 'none' });
    });
});

describe('rebaseDeviceForm', () => {
    const previous = deviceFormFromDevice(device);
    const incoming = { ...previous, deviceName: 'Back Gate', wifiSsid: 'Warehouse' };

    it('takes every incoming value when nothing was edited', () => {
        expect(rebaseDeviceForm(previous, previous, incoming)).toEqual(incoming);
    });

    it('keeps edited fields and takes incoming values for untouched ones', () => {
        const draft = { ...previous, deviceName: 'My Edit' };
        expect(rebaseDeviceForm(draft, previous, incoming)).toEqual({
            ...incoming,
            deviceName: 'My Edit',
        });
    });

    it('keeps every edit when all fields were touched', () => {
        const draft = {
            deviceName: 'a',
            wifiSsid: 'b',
            wifiPassword: 'c-c-c-c-c',
            country_code: '+1',
        };
        expect(rebaseDeviceForm(draft, previous, incoming)).toEqual(draft);
    });

    it('takes the incoming value when the edit was reverted to the old baseline', () => {
        const draft = { ...previous, deviceName: 'typed' };
        const reverted = { ...draft, deviceName: previous.deviceName };
        expect(rebaseDeviceForm(reverted, previous, incoming).deviceName).toBe('Back Gate');
    });
});
