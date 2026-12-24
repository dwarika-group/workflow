import { describe, expect, it } from 'vitest';
import {
    COUNTRIES,
    deviceFormFromDevice,
    deviceQrPayload,
    findCountryByName,
    pickDefaultTimezone,
    rebaseDeviceForm,
    timezoneLabel,
    deviceScreensaverChanges,
    screensaverProblems,
    screensaverRowMessage,
    screensaverRowRequired,
    screensaverRowsForSave,
    screensaverRowServerErrors,
} from 'features/attendance/devices/dialog/Device/DeviceDialog.model';
import {
    DEVICE_SCREENSAVER_MAX,
    DEVICE_SCREENSAVER_SIZE_MAX,
    SCREENSAVER_MESSAGES,
    canAddScreensaver,
    screensaverDimensionProblem,
    screensaverFileProblem,
} from '../../server/src/util/deviceScreensavers';
import { replaceDeviceScreensavers, upsertDeviceScreensaver } from 'features/attendance/devices/Device.cache';
import { createSourceTracker } from 'components/Dialog/ContentDialog/ContentDialog.model';

const usa = findCountryByName('United States')!;
const canada = findCountryByName('Canada')!;
const timezone = usa.timezones[1]!.name;

const device = { id: 'd1', name: 'Front Gate', timezone, status: 'ENABLED' as const };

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
        expect(deviceFormFromDevice(device)).toEqual({
            deviceName: 'Front Gate',
            status: 'ENABLED',
            country: 'United States',
            timezone,
            screensavers: [],
        });
    });

    it('keeps the key order the dirty check serializes', () => {
        expect(Object.keys(deviceFormFromDevice(device))).toEqual([
            'deviceName',
            'status',
            'country',
            'timezone',
            'screensavers',
        ]);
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
    const incoming = {
        deviceName: 'Back Gate',
        status: 'ENABLED' as const,
        country: 'Canada',
        timezone: canada.timezones[0]!.name,
        screensavers: [{ id: 'v1', name: 'Welcome', data: null }],
    };

    it('takes every incoming value when nothing was edited', () => {
        expect(rebaseDeviceForm(previous, previous, incoming)).toEqual(incoming);
    });

    it('keeps edited fields and takes incoming values for untouched ones', () => {
        const draft = { ...previous, deviceName: 'My Edit' };
        expect(rebaseDeviceForm(draft, previous, incoming)).toEqual({ ...incoming, deviceName: 'My Edit' });
    });

    it('keeps an edited time zone together with its country', () => {
        const draft = { ...previous, timezone: usa.timezones[0]!.name };
        expect(rebaseDeviceForm(draft, previous, incoming)).toEqual({
            ...draft,
            deviceName: 'Back Gate',
            status: 'ENABLED' as const,
            screensavers: incoming.screensavers,
        });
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

describe('device screensaver rows', () => {
    const fileA = '12345678901231700000000000.mp4';
    const fileB = '22345678901231700000000000.mp4';
    const screensavers = [
        { id: 'v1', name: 'Welcome', data: fileA },
        { id: 'v2', name: 'Safety', data: fileB },
    ];
    const none = new Set<number>();
    const picked = new File(['x'], 'a.mp4', { type: 'video/mp4' });

    it('maps the device screensavers into the form rows', () => {
        expect(deviceFormFromDevice(device, screensavers).screensavers).toEqual(screensavers);
    });

    it('takes incoming screensaver rows from another device when the rows were untouched', () => {
        const previous = deviceFormFromDevice(device, screensavers);
        const incoming = { ...previous, screensavers: [{ id: 'v1', name: 'Renamed', data: fileB }] };
        expect(rebaseDeviceForm(previous, previous, incoming).screensavers).toEqual(incoming.screensavers);
    });

    it('keeps edited screensaver rows over incoming ones', () => {
        const previous = deviceFormFromDevice(device, screensavers);
        const draft = { ...previous, screensavers: [...previous.screensavers, { name: 'Mine' }] };
        const incoming = { ...previous, screensavers: [] };
        expect(rebaseDeviceForm(draft, previous, incoming).screensavers).toEqual(draft.screensavers);
    });

    it('keeps each device screensavers apart in the store and replays events over a fetch', () => {
        const other = { id: 'o1', name: 'Other', data: fileA, device_id: 'd2' };
        const stale = { id: 'v9', name: 'Old', data: fileB, device_id: 'd1' };
        const fetched = screensavers.map((item) => ({ ...item, device_id: 'd1' }));
        const replaced = replaceDeviceScreensavers([other, stale], 'd1', fetched);
        expect(replaced).toEqual([other, ...fetched]);
        const created = { id: 'v3', name: 'Night', data: fileB, device_id: 'd1' };
        const renamed = { ...fetched[0]!, name: 'Renamed' };
        const queued = [
            (list: typeof replaced) => upsertDeviceScreensaver(list, created),
            (list: typeof replaced) => upsertDeviceScreensaver(list, renamed),
            (list: typeof replaced) => list.filter(({ id }) => id !== 'v2'),
        ];
        expect(queued.reduce((list, update) => update(list), replaced)).toEqual([other, renamed, created]);
    });

    it('rebases an open dialog onto incoming screensavers when its rows were untouched', () => {
        const previous = deviceFormFromDevice(device, screensavers);
        const incoming = deviceFormFromDevice(device, [{ id: 'v3', name: 'Night', data: fileB }]);
        expect(rebaseDeviceForm(previous, previous, incoming)).toEqual(incoming);
    });

    it('treats a lone completely empty row as optional and drops it on save', () => {
        const rows = [{ name: '' }];
        expect(screensaverProblems(rows, none)).toEqual([{ name: false, file: false }]);
        expect(screensaverRowRequired(rows, none, 0)).toBe(false);
        expect(screensaverRowsForSave(rows, none)).toEqual([]);
    });

    it('needs a file on a lone row with only a name', () => {
        const rows = [{ name: 'Welcome' }];
        expect(screensaverProblems(rows, none)).toEqual([{ name: false, file: true }]);
        expect(screensaverRowRequired(rows, none, 0)).toBe(true);
        expect(screensaverRowMessage(screensaverProblems(rows, none)[0])).toBe(SCREENSAVER_MESSAGES.file);
    });

    it('needs a name on a lone row with only a file', () => {
        const rows = [{ name: ' ' }];
        expect(screensaverProblems(rows, new Set([0]))).toEqual([{ name: true, file: false }]);
        expect(screensaverRowRequired(rows, new Set([0]), 0)).toBe(true);
        expect(screensaverRowMessage(screensaverProblems(rows, new Set([0]))[0])).toBe(SCREENSAVER_MESSAGES.name);
    });

    it('accepts a row with a name and a picked or uploaded file without the asterisk', () => {
        const rows = [{ name: 'Welcome' }, { id: 'v1', name: 'Safety', data: fileA }];
        expect(screensaverProblems(rows, new Set([0]))).toEqual([
            { name: false, file: false },
            { name: false, file: false },
        ]);
        expect(screensaverRowRequired(rows, new Set([0]), 0)).toBe(false);
        expect(screensaverRowRequired(rows, new Set([0]), 1)).toBe(false);
        expect(screensaverRowsForSave(rows, new Set([0]))).toEqual([0, 1]);
    });

    it('makes every incomplete row mandatory once more rows exist', () => {
        const rows = [{ name: '' }, { name: 'Ok', data: fileA }, { name: '' }, { name: 'Named' }];
        const pending = new Set([2]);
        expect(screensaverProblems(rows, pending)).toEqual([
            { name: true, file: true },
            { name: false, file: false },
            { name: true, file: false },
            { name: false, file: true },
        ]);
        expect(rows.map((_, index) => screensaverRowRequired(rows, pending, index))).toEqual([true, false, true, true]);
        expect(screensaverRowMessage(undefined)).toBe('');
    });

    it('stops adding rows at ten', () => {
        expect(canAddScreensaver(DEVICE_SCREENSAVER_MAX - 1)).toBe(true);
        expect(canAddScreensaver(DEVICE_SCREENSAVER_MAX)).toBe(false);
        expect(DEVICE_SCREENSAVER_MAX).toBe(10);
    });

    it('splits a save into removals, modifications and creations', () => {
        const submitted = [
            { id: 'v1', name: ' Welcome ' },
            { id: 'v2', name: 'Renamed' },
            { name: 'New' },
            { name: 'No file' },
        ];
        expect(deviceScreensaverChanges(submitted, { 2: picked }, screensavers)).toEqual({
            remove: [],
            modify: [{ index: 1, data: fileB, name: 'Renamed' }],
            create: [{ index: 2, name: 'New', file: picked }],
        });
        expect(deviceScreensaverChanges([{ id: 'v1', name: 'Welcome' }], { 0: picked }, screensavers)).toEqual({
            remove: [fileB],
            modify: [],
            create: [],
        });
    });

    it('rejects anything but an mp4 up to 300 MB at 1080 by 1920', () => {
        expect(DEVICE_SCREENSAVER_SIZE_MAX).toBe(300 * 1024 * 1024);
        expect(screensaverFileProblem({ type: 'video/webm', size: 1 })).toBe(SCREENSAVER_MESSAGES.type);
        expect(screensaverFileProblem({ type: 'video/mp4', size: DEVICE_SCREENSAVER_SIZE_MAX + 1 })).toBe(
            SCREENSAVER_MESSAGES.size,
        );
        expect(screensaverFileProblem({ type: 'video/mp4', size: DEVICE_SCREENSAVER_SIZE_MAX })).toBeNull();
        expect(screensaverDimensionProblem(1920, 1080)).toBe(SCREENSAVER_MESSAGES.dimensions);
        expect(screensaverDimensionProblem(1080, 1920)).toBeNull();
    });

    it('reads server row errors by index', () => {
        expect(screensaverRowServerErrors({ 'screensavers.1.name': 'Too long', name: 'x' })).toEqual({
            1: { name: 'Too long' },
        });
    });
});
