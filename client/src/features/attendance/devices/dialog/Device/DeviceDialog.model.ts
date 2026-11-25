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
        wifiSsid: device.wifi_ssid,
        wifiPassword: device.wifi_password,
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
        wifiSsid: keepEditOrTake(draft.wifiSsid, previous.wifiSsid, incoming.wifiSsid),
        wifiPassword: keepEditOrTake(draft.wifiPassword, previous.wifiPassword, incoming.wifiPassword),
        country_code: keepEditOrTake(draft.country_code, previous.country_code, incoming.country_code),
    };
}

const parseUtcOffset = (offset: string | null | undefined): number => {
    const m = /^([+-])(\d{2}):(\d{2})$/.exec(offset ?? '+05:30');
    if (!m) return 330;
    const sign = m[1] === '+' ? 1 : -1;
    return sign * (parseInt(m[2]!, 10) * 60 + parseInt(m[3]!, 10));
};

export function buildDeviceTimestamp(gmtOffset: string | null | undefined): { timestamp: string; day_of_week: number } {
    const offsetMin = parseUtcOffset(gmtOffset);
    const local = new Date(Date.now() + offsetMin * 60000);
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`;
    return { timestamp, day_of_week: local.getUTCDay() };
}

export const BLE_SERVICE_UUID = import.meta.env.VITE_BLE_SERVICE_UUID as string;
export const BLE_RX_UUID = import.meta.env.VITE_BLE_RX_UUID as string;
export const BLE_TX_UUID = import.meta.env.VITE_BLE_TX_UUID as string;
export const RESPONSE_TIMEOUT_MS = 15000;
export const RETRY_DELAY_MS = 2000;
export const MIN_DEVICE_NAME_CHARS = 1;
export const MIN_WIFI_PASSWORD_CHARS = 5;
export const MAX_WIFI_PASSWORD_CHARS = 300;
