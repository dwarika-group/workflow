import { describe, expect, it } from 'vitest';
import {
    compassPoint,
    formatCharging,
    formatClockOffset,
    formatDeviceTime,
    formatHeading,
    formatNetwork,
    formatSpace,
    formatTemperature,
    formatUptime,
    nextRingerMode,
    type DeviceVitals,
} from 'features/attendance/devices/deviceVitals';

const vitals = (overrides: Partial<DeviceVitals> = {}): DeviceVitals => ({
    battery_charging: false,
    widget: 'CLOCK',
    faces: [],
    device_time: Date.UTC(2026, 11, 25, 4, 30, 0),
    timezone: 'Asia/Kolkata',
    network_type: 'WIFI',
    location_status: 'LOCKED',
    queued_punches: 0,
    uptime: 0,
    model: 'Google Pixel',
    android_version: '12',
    received_at: Date.UTC(2026, 11, 25, 4, 30, 0),
    ...overrides,
});

describe('device vitals formatting', () => {
    it('names the eight compass points', () => {
        expect([0, 44, 46, 90, 135, 180, 225, 270, 315, 338, 359, -90].map(compassPoint)).toEqual([
            'N',
            'NE',
            'NE',
            'E',
            'SE',
            'S',
            'SW',
            'W',
            'NW',
            'N',
            'N',
            'W',
        ]);
        expect(formatHeading(vitals({ screen_heading: 359.6 }))).toBe('0° N');
        expect(formatHeading(vitals({ screen_heading: 212.2 }))).toBe('212° SW');
        expect(formatHeading(vitals())).toBe('—');
    });

    it('shows the temperature in both units', () => {
        expect(formatTemperature(vitals({ battery_temperature: 31.5 }))).toBe('31.5 °C / 88.7 °F');
        expect(formatTemperature(vitals())).toBe('—');
    });

    it('names the charging source', () => {
        expect(formatCharging(vitals())).toBe('Not charging');
        expect(formatCharging(vitals({ battery_charging: true, battery_source: 'AC' }))).toBe('Charging (charger)');
        expect(formatCharging(vitals({ battery_charging: true }))).toBe('Charging');
    });

    it('shows the device time in its own zone and the clock offset', () => {
        const sample = vitals();
        expect(formatDeviceTime(sample, sample.received_at)).toBe('Fri, 25 Dec 2026, 10:00:00');
        expect(formatDeviceTime(sample, sample.received_at + 2_000)).toBe('Fri, 25 Dec 2026, 10:00:02');
        expect(formatClockOffset(sample)).toBe('Accurate');
        expect(formatClockOffset(vitals({ received_at: sample.device_time + 30_000 }))).toBe('Behind');
        expect(formatClockOffset(vitals({ received_at: sample.device_time - 5_000 }))).toBe('Ahead');
    });

    it('describes the network strength', () => {
        expect(formatNetwork(vitals({ network_level: 3, network_signal: -61 }))).toBe('Wi-Fi, 3/4 bars, -61 dBm');
        expect(formatNetwork(vitals({ network_type: 'CELLULAR', network_level: 2 }))).toBe('Mobile data, 2/4 bars');
        expect(formatNetwork(vitals({ network_type: 'NONE' }))).toBe('No network');
    });

    it('formats space and uptime', () => {
        expect(formatSpace(2 * 1024 ** 3, 8 * 1024 ** 3)).toBe('2.0 GB free of 8.0 GB');
        expect(formatSpace(undefined, 1)).toBe('—');
        expect(formatUptime(42 * 60_000)).toBe('42 min');
        expect(formatUptime(3 * 3_600_000 + 5 * 60_000)).toBe('3 h 5 min');
        expect(formatUptime(2 * 86_400_000 + 4 * 3_600_000)).toBe('2 d 4 h');
    });

    it('cycles the sound mode', () => {
        expect(nextRingerMode('RING')).toBe('VIBRATE');
        expect(nextRingerMode('VIBRATE')).toBe('SILENT');
        expect(nextRingerMode('SILENT')).toBe('RING');
        expect(nextRingerMode(undefined)).toBe('RING');
    });
});
