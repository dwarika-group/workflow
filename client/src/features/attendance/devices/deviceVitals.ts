export type DeviceWidget = 'CLOCK' | 'CAMERA' | 'SCREENSAVER';
export type DeviceRingerMode = 'RING' | 'VIBRATE' | 'SILENT';
export type DeviceNetworkType = 'WIFI' | 'CELLULAR' | 'ETHERNET' | 'OTHER' | 'NONE';
export type DeviceLocationStatus = 'UNAVAILABLE' | 'OFF' | 'SEARCHING' | 'LOCKED' | 'OUTSIDE';
export type DeviceVolumeDirection = 'UP' | 'DOWN';

export interface DeviceVitals {
    battery_percent?: number;
    battery_charging: boolean;
    battery_source?: 'AC' | 'USB' | 'WIRELESS' | 'DOCK';
    battery_temperature?: number;
    battery_health?: 'GOOD' | 'OVERHEAT' | 'DEAD' | 'OVER_VOLTAGE' | 'COLD' | 'FAILURE';
    battery_voltage?: number;
    volume_percent?: number;
    ringer_mode?: DeviceRingerMode;
    ringer_control?: boolean;
    tilt_angle?: number;
    screen_heading?: number;
    thermal_status?: 'NONE' | 'LIGHT' | 'MODERATE' | 'SEVERE' | 'CRITICAL' | 'EMERGENCY' | 'SHUTDOWN';
    widget: DeviceWidget;
    faces: string[];
    device_time: number;
    timezone: string;
    network_type: DeviceNetworkType;
    network_signal?: number;
    network_level?: number;
    network_speed?: number;
    network_ip?: string;
    location_status: DeviceLocationStatus;
    location_distance?: number;
    queued_punches: number;
    memory_free?: number;
    memory_total?: number;
    storage_free?: number;
    storage_total?: number;
    uptime: number;
    model: string;
    android_version: string;
    app_version?: string;
    received_at: number;
}

export const DEVICE_VITALS_WATCH_TIMEOUT_MS = 8_000;
export const DEVICE_VOLUME_TIMEOUT_MS = 6_000;
export const DEVICE_VITALS_STALE_MS = 10_000;

const UNKNOWN = '—';
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const NETWORK_NAMES: Record<DeviceNetworkType, string> = {
    WIFI: 'Wi-Fi',
    CELLULAR: 'Mobile data',
    ETHERNET: 'Ethernet',
    OTHER: 'Other',
    NONE: 'No network',
};
const WIDGET_NAMES: Record<DeviceWidget, string> = { CLOCK: 'Clock', CAMERA: 'Camera', SCREENSAVER: 'Screensaver' };
export const RINGER_NAMES: Record<DeviceRingerMode, string> = { RING: 'Ring', VIBRATE: 'Vibrate', SILENT: 'Silent' };
const RINGER_CYCLE: readonly DeviceRingerMode[] = ['RING', 'VIBRATE', 'SILENT'];
const SOURCE_NAMES = { AC: 'charger', USB: 'USB', WIRELESS: 'wireless', DOCK: 'dock' } as const;
const LOCATION_NAMES: Record<DeviceLocationStatus, string> = {
    UNAVAILABLE: 'No permission',
    OFF: 'Turned off',
    SEARCHING: 'Searching',
    LOCKED: 'Inside the area',
    OUTSIDE: 'Outside the area',
};

const titleCase = (value: string): string =>
    value
        .toLowerCase()
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');

export const compassPoint = (degrees: number): string =>
    COMPASS[Math.round((((degrees % 360) + 360) % 360) / 45) % COMPASS.length]!;

export const formatBattery = (vitals: DeviceVitals): string =>
    vitals.battery_percent === undefined ? UNKNOWN : `${vitals.battery_percent}%`;

export const formatCharging = (vitals: DeviceVitals): string => {
    if (!vitals.battery_charging) return 'Not charging';
    return vitals.battery_source ? `Charging (${SOURCE_NAMES[vitals.battery_source]})` : 'Charging';
};

export const formatVolume = (vitals: DeviceVitals): string =>
    vitals.volume_percent === undefined ? UNKNOWN : `${vitals.volume_percent}%`;

export const formatTilt = (vitals: DeviceVitals): string =>
    vitals.tilt_angle === undefined ? UNKNOWN : `${Math.round(vitals.tilt_angle)}°`;

export const formatHeading = (vitals: DeviceVitals): string =>
    vitals.screen_heading === undefined
        ? UNKNOWN
        : `${Math.round(vitals.screen_heading) % 360}° ${compassPoint(vitals.screen_heading)}`;

export const formatTemperature = (vitals: DeviceVitals): string => {
    const celsius = vitals.battery_temperature;
    if (celsius === undefined) return UNKNOWN;
    return `${celsius.toFixed(1)} °C / ${((celsius * 9) / 5 + 32).toFixed(1)} °F`;
};

export const formatWidget = (vitals: DeviceVitals): string => WIDGET_NAMES[vitals.widget];

export const formatRinger = (vitals: DeviceVitals): string =>
    vitals.ringer_mode ? RINGER_NAMES[vitals.ringer_mode] : UNKNOWN;

export const nextRingerMode = (mode: DeviceRingerMode | undefined): DeviceRingerMode =>
    mode ? RINGER_CYCLE[(RINGER_CYCLE.indexOf(mode) + 1) % RINGER_CYCLE.length]! : 'RING';

export function formatDeviceTime(vitals: DeviceVitals, now: number = Date.now()): string {
    const time = vitals.device_time + Math.max(0, now - vitals.received_at);
    try {
        return new Intl.DateTimeFormat('en-GB', {
            timeZone: vitals.timezone,
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        }).format(time);
    } catch {
        return new Date(time).toISOString();
    }
}

export function formatClockOffset(vitals: DeviceVitals): string {
    const seconds = Math.round((vitals.device_time - vitals.received_at) / 1000);
    if (Math.abs(seconds) < 2) return 'Accurate';
    return seconds > 0 ? 'Ahead' : 'Behind';
}

export function formatNetwork(vitals: DeviceVitals): string {
    const name = NETWORK_NAMES[vitals.network_type];
    if (vitals.network_type === 'NONE' || vitals.network_type === 'ETHERNET') return name;
    const parts = [
        vitals.network_level === undefined ? null : `${vitals.network_level}/4 bars`,
        vitals.network_signal === undefined ? null : `${vitals.network_signal} dBm`,
    ].filter(Boolean);
    return parts.length ? `${name}, ${parts.join(', ')}` : name;
}

export const formatNetworkSpeed = (vitals: DeviceVitals): string =>
    vitals.network_speed === undefined ? UNKNOWN : `${(vitals.network_speed / 1000).toFixed(1)} Mbps`;

export const formatLocation = (vitals: DeviceVitals): string => {
    const name = LOCATION_NAMES[vitals.location_status];
    return vitals.location_distance === undefined ? name : `${name} (${vitals.location_distance} m)`;
};

export const formatThermal = (vitals: DeviceVitals): string =>
    vitals.thermal_status ? titleCase(vitals.thermal_status) : UNKNOWN;

export const formatBatteryHealth = (vitals: DeviceVitals): string => {
    const health = vitals.battery_health ? titleCase(vitals.battery_health) : UNKNOWN;
    return vitals.battery_voltage === undefined ? health : `${health}, ${(vitals.battery_voltage / 1000).toFixed(2)} V`;
};

const GIGABYTE = 1024 ** 3;

export function formatSpace(free: number | undefined, total: number | undefined): string {
    if (free === undefined || total === undefined || total <= 0) return UNKNOWN;
    return `${(free / GIGABYTE).toFixed(1)} GB free of ${(total / GIGABYTE).toFixed(1)} GB`;
}

export function formatUptime(milliseconds: number): string {
    const minutes = Math.floor(milliseconds / 60_000);
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor((minutes % 1440) / 60);
    const rest = minutes % 60;
    if (days > 0) return `${days} d ${hours} h`;
    if (hours > 0) return `${hours} h ${rest} min`;
    return `${rest} min`;
}

export const formatSystem = (vitals: DeviceVitals): string =>
    [vitals.model, `Android ${vitals.android_version}`].filter(Boolean).join(', ');
