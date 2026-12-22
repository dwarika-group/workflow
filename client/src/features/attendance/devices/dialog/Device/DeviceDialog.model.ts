import { API_URL, TIMEZONE } from 'config/env';
import countriesData from '@shared/device-countries';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import type { DeviceInitialForm } from './DeviceDialog.types';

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

export const DEVICE_SETUP_STEPS = [
    'Install the app and open it once done.',
    'Allow camera, location and storage access.',
    'Point the back camera at this QR code.',
    'Wait until all employees finish loading.',
] as const;

export const DEVICE_REPAIR_WARNING =
    'Pairing again disconnects the phone already paired with this device. It stops working right away.';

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

export function deviceFormFromDevice(device: AttendanceDevice): DeviceInitialForm {
    return {
        deviceName: device.name,
        country: findCountryForTimezone(device.timezone)?.name ?? '',
        timezone: device.timezone,
    };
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
        country: place.country,
        timezone: place.timezone,
    };
}

export function deviceQrPayload(id: string, code?: string, api: string = API_URL): string {
    return JSON.stringify({ id, code, api });
}
