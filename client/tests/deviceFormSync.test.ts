import { describe, expect, it } from 'vitest';
import {
    COUNTRIES,
    deviceFormFromDevice,
    deviceQrPayload,
    findCountryByName,
    pickDefaultTimezone,
    rebaseDeviceForm,
    timezoneLabel,
} from 'features/attendance/devices/dialog/Device/DeviceDialog.model';
import { createSourceTracker } from 'components/Dialog/ContentDialog/ContentDialog.model';

const usa = findCountryByName('United States')!;
const canada = findCountryByName('Canada')!;
const timezone = usa.timezones[1]!.name;

const device = { id: 'd1', name: 'Front Gate', timezone };

describe('device countries', () => {
    it('lists every time zone under exactly one country', () => {
        const zones = COUNTRIES.flatMap((c) => c.timezones.map((t) => t.name));
        expect(new Set(zones).size).toBe(zones.length);
        expect(usa.timezones.length).toBeGreaterThan(1);
    });

    it('orders countries by name with Other last', () => {
        const names = COUNTRIES.map((c) => c.name);
        expect(names.at(-1)).toBe('Other');
        expect(names.slice(0, -1)).toEqual([...names.slice(0, -1)].sort((a, b) => a.localeCompare(b)));
    });

    it('keeps countries that share a phone code apart', () => {
        expect(usa.code).toBe(canada.code);
        expect(deviceFormFromDevice({ ...device, timezone: canada.timezones[0]!.name }).country).toBe('Canada');
    });

    it('defaults to the first zone of a country unless the app zone is in it', () => {
        expect(pickDefaultTimezone(usa, 'Asia/Kolkata')).toBe(usa.timezones[0]!.name);
        expect(pickDefaultTimezone(usa, timezone)).toBe(timezone);
        expect(pickDefaultTimezone(undefined)).toBe('');
    });

    it('labels a zone with spaces and its offset', () => {
        expect(timezoneLabel({ name: 'America/New_York', offset: '-05:00' })).toBe('America/New York (UTC-05:00)');
    });
});

describe('deviceFormFromDevice', () => {
    it('maps a device to the dialog form with the country resolved from the timezone', () => {
        expect(deviceFormFromDevice(device)).toEqual({ deviceName: 'Front Gate', country: 'United States', timezone });
    });

    it('keeps the key order the dirty check serializes', () => {
        expect(Object.keys(deviceFormFromDevice(device))).toEqual(['deviceName', 'country', 'timezone']);
    });

    it('falls back to an empty country for an unknown timezone', () => {
        expect(deviceFormFromDevice({ ...device, timezone: 'Mars/Olympus' }).country).toBe('');
    });

    it('ignores fields the form never shows when comparing sources', () => {
        const tracker = createSourceTracker(deviceFormFromDevice(device));
        const later = { ...device, created_at: '2026-01-01T00:00:00Z' };
        expect(tracker.observe(deviceFormFromDevice(later), true, () => true)).toEqual({ kind: 'none' });
    });
});

describe('rebaseDeviceForm', () => {
    const previous = deviceFormFromDevice(device);
    const incoming = { deviceName: 'Back Gate', country: 'Canada', timezone: canada.timezones[0]!.name };

    it('takes every incoming value when nothing was edited', () => {
        expect(rebaseDeviceForm(previous, previous, incoming)).toEqual(incoming);
    });

    it('keeps edited fields and takes incoming values for untouched ones', () => {
        const draft = { ...previous, deviceName: 'My Edit' };
        expect(rebaseDeviceForm(draft, previous, incoming)).toEqual({ ...incoming, deviceName: 'My Edit' });
    });

    it('keeps an edited time zone together with its country', () => {
        const draft = { ...previous, timezone: usa.timezones[0]!.name };
        expect(rebaseDeviceForm(draft, previous, incoming)).toEqual({ ...draft, deviceName: 'Back Gate' });
    });

    it('takes the incoming value when the edit was reverted to the old baseline', () => {
        const reverted = { ...previous, deviceName: previous.deviceName };
        expect(rebaseDeviceForm(reverted, previous, incoming).deviceName).toBe('Back Gate');
    });
});

describe('deviceQrPayload', () => {
    it('lists id, code and api in that order', () => {
        const payload = deviceQrPayload('d1', 'c0de', 'https://api.example.com/api/v1');
        expect(payload).toBe('{"id":"d1","code":"c0de","api":"https://api.example.com/api/v1"}');
    });

    it('leaves the code out until one is given', () => {
        expect(JSON.parse(deviceQrPayload('d1', undefined, 'https://api.example.com/api/v1'))).toEqual({
            id: 'd1',
            api: 'https://api.example.com/api/v1',
        });
    });
});
