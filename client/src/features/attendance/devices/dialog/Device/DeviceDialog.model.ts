import { API_URL, TIMEZONE } from 'config/env';
import {
    SCREENSAVER_MESSAGES,
    isScreensaverRowRequired,
    screensaverRowProblems,
    screensaverRowsToSave,
    type ScreensaverRowProblem,
    type ScreensaverRowState,
} from '@shared/device-screensavers';
import countriesData from '@shared/device-countries';
import type {
    AttendanceDevice,
    AttendanceDeviceScreensaver,
} from 'features/attendance/shared/service/AttendanceService';
import type {
    DeviceDialogTab,
    DeviceInitialForm,
    DeviceScreensaverChanges,
    DeviceScreensaverEntry,
} from './DeviceDialog.types';

export interface DeviceTimezoneOption {
    name: string;
    offset: string;
}

export interface DeviceCountryOption {
    name: string;
    code: string;
    timezones: DeviceTimezoneOption[];
}

const OTHER_COUNTRY = 'Other';

export const DEVICE_DIALOG_TABS: { id: DeviceDialogTab; label: string }[] = [
    { id: 'general', label: 'General' },
    { id: 'pairing', label: 'Pairing' },
    { id: 'vitals', label: 'Vitals' },
];

export const DEVICE_SETUP_STEPS = [
    'Install the app and open it once done.',
    'Allow camera, location and storage access.',
    'Point the back camera at this QR code.',
    'Wait until all employees finish loading.',
] as const;

export const DEVICE_REPAIR_WARNING = 'Note: Pairing again disconnects the old device.';

export const DEVICE_DISABLED_MESSAGE = 'Device is disabled.';

export const DEVICE_STATUS_OPTIONS = [
    { value: 'ENABLED', label: 'Enabled' },
    { value: 'DISABLED', label: 'Disabled' },
] as const;

export const COUNTRIES: DeviceCountryOption[] = [...(countriesData as DeviceCountryOption[])].sort(
    (a, b) => Number(a.name === OTHER_COUNTRY) - Number(b.name === OTHER_COUNTRY) || a.name.localeCompare(b.name),
);

export function findCountryByName(name: string): DeviceCountryOption | undefined {
    return COUNTRIES.find((c) => c.name === name);
}

export function pickDefaultTimezone(country: DeviceCountryOption | undefined, timezone: string = TIMEZONE): string {
    if (!country) return '';
    return (country.timezones.find((t) => t.name === timezone) ?? country.timezones[0])?.name ?? '';
}

export function timezoneLabel(zone: DeviceTimezoneOption): string {
    return `${zone.name.replace(/_/g, ' ')} (UTC${zone.offset})`;
}

export function findCountryForTimezone(timezone: string | undefined): DeviceCountryOption | undefined {
    if (!timezone) return undefined;
    return COUNTRIES.find((c) => c.timezones.some((t) => t.name === timezone));
}

export const SCREENSAVER_LIST_MAX_HEIGHT = 235;

export const screensaverPreviewKey = (screensaverId: string): string => `device-screensaver:${screensaverId}`;

export const newScreensaver = (): DeviceScreensaverEntry => ({ name: '' });

export function screensaverEntries(screensavers: readonly AttendanceDeviceScreensaver[]): DeviceScreensaverEntry[] {
    return screensavers.map(({ id, name, data }) => ({ id, name, data }));
}

export function deviceFormFromDevice(
    device: AttendanceDevice,
    screensavers: readonly AttendanceDeviceScreensaver[] = [],
): DeviceInitialForm {
    return {
        deviceName: device.name,
        status: device.status,
        country: findCountryForTimezone(device.timezone)?.name ?? '',
        timezone: device.timezone,
        screensavers: screensaverEntries(screensavers),
    };
}

export function screensaverRowStates(
    rows: readonly DeviceScreensaverEntry[],
    pendingIndexes: ReadonlySet<number>,
): ScreensaverRowState[] {
    return rows.map(({ name, data }, index) => ({ name, hasFile: !!data || pendingIndexes.has(index) }));
}

export function screensaverRowRequired(
    rows: readonly DeviceScreensaverEntry[],
    pendingIndexes: ReadonlySet<number>,
    index: number,
): boolean {
    return isScreensaverRowRequired(screensaverRowStates(rows, pendingIndexes), index);
}

export function screensaverProblems(
    rows: readonly DeviceScreensaverEntry[],
    pendingIndexes: ReadonlySet<number>,
): ScreensaverRowProblem[] {
    return screensaverRowProblems(screensaverRowStates(rows, pendingIndexes));
}

export function screensaverRowMessage(problem: ScreensaverRowProblem | undefined): string {
    if (problem?.name) return SCREENSAVER_MESSAGES.name;
    if (problem?.file) return SCREENSAVER_MESSAGES.file;
    return '';
}

export function screensaverRowsForSave(
    rows: readonly DeviceScreensaverEntry[],
    pendingIndexes: ReadonlySet<number>,
): number[] {
    const states = screensaverRowStates(rows, pendingIndexes).map((state, index) => ({ ...state, index }));
    return screensaverRowsToSave(states).map(({ index }) => index);
}

export function deviceScreensaverChanges(
    submitted: readonly DeviceScreensaverEntry[],
    files: Readonly<Record<number, File>>,
    previous: readonly DeviceScreensaverEntry[] = [],
): DeviceScreensaverChanges {
    const known = new Map(previous.flatMap((screensaver) => (screensaver.id ? [[screensaver.id, screensaver]] : [])));
    const keptIds = new Set(submitted.flatMap(({ id }) => (id && known.has(id) ? [id] : [])));
    const changes: DeviceScreensaverChanges = {
        remove: previous.flatMap(({ id, data }) => (id && !keptIds.has(id) && data ? [data] : [])),
        modify: [],
        create: [],
    };
    submitted.forEach(({ id, name }, index) => {
        const trimmed = name.trim();
        const file = files[index];
        const old = id ? known.get(id) : undefined;
        if (!old || !old.data) {
            if (file) changes.create.push({ index, name: trimmed, file });
            return;
        }
        if (old.name !== trimmed) changes.modify.push({ index, data: old.data, name: trimmed });
    });
    return changes;
}

export function screensaverRowServerErrors(
    fieldErrors: Record<string, string>,
): Record<number, Record<string, string>> {
    const rows: Record<number, Record<string, string>> = {};
    for (const [path, message] of Object.entries(fieldErrors)) {
        const [first, second, ...rest] = path.split('.');
        if (first !== 'screensavers' || second === undefined || !/^\d+$/.test(second)) continue;
        (rows[Number(second)] ??= {})[rest.join('.') || 'name'] = message;
    }
    return rows;
}

export function readScreensaverDimensions(file: Blob): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const element = document.createElement('video');
        const finish = () => {
            element.removeAttribute('src');
            element.load();
            URL.revokeObjectURL(url);
        };
        element.preload = 'metadata';
        element.muted = true;
        element.onloadedmetadata = () => {
            const size = { width: element.videoWidth, height: element.videoHeight };
            finish();
            resolve(size);
        };
        element.onerror = () => {
            finish();
            reject(new Error(SCREENSAVER_MESSAGES.unreadable));
        };
        element.src = url;
    });
}

const keepEditOrTake = (draft: string, previous: string, incoming: string): string =>
    draft === previous ? incoming : draft;

export function rebaseDeviceForm(
    draft: DeviceInitialForm,
    previous: DeviceInitialForm,
    incoming: DeviceInitialForm,
): DeviceInitialForm {
    const placeUntouched = draft.country === previous.country && draft.timezone === previous.timezone;
    const place = placeUntouched ? incoming : draft;
    return {
        deviceName: keepEditOrTake(draft.deviceName, previous.deviceName, incoming.deviceName),
        status: draft.status === previous.status ? incoming.status : draft.status,
        country: place.country,
        timezone: place.timezone,
        screensavers:
            JSON.stringify(draft.screensavers) === JSON.stringify(previous.screensavers)
                ? incoming.screensavers
                : draft.screensavers,
    };
}

export function deviceQrPayload(id: string, code?: string, api: string = API_URL): string {
    return JSON.stringify({ id, code, api });
}
