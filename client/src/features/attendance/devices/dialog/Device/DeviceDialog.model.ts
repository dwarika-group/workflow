import { TIMEZONE } from 'utils/dayjs';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import countriesData from './DeviceDialog.countries.json';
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

export const COUNTRIES: DeviceCountryOption[] = countriesData as DeviceCountryOption[];

export function pickDefaultCountry(countries: DeviceCountryOption[] = COUNTRIES, timezone: string = TIMEZONE) {
    return (
        countries.find((c) => c.timezones.some((t) => t.name === timezone)) ?? countries.find((c) => c.code === '+91')
    );
}

export function findCountryForTimezone(timezone: string | undefined): DeviceCountryOption | undefined {
    if (!timezone) return undefined;
    return COUNTRIES.find((c) => c.timezones.some((t) => t.name === timezone));
}

export function deviceFormFromDevice(device: AttendanceDevice): DeviceInitialForm {
    return {
        deviceName: device.name,
        country_code: findCountryForTimezone(device.timezone)?.code ?? '',
    };
}

const keepEditOrTake = (draft: string, previous: string, incoming: string): string =>
    draft === previous ? incoming : draft;

export function rebaseDeviceForm(
    draft: DeviceInitialForm,
    previous: DeviceInitialForm,
    incoming: DeviceInitialForm,
): DeviceInitialForm {
    return {
        deviceName: keepEditOrTake(draft.deviceName, previous.deviceName, incoming.deviceName),
        country_code: keepEditOrTake(draft.country_code, previous.country_code, incoming.country_code),
    };
}

export const MIN_DEVICE_NAME_CHARS = 1;
