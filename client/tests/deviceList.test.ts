import { describe, it, expect } from 'vitest';
import {
    sortDevicesByName,
    withCreatedDevice,
    withPendingDevice,
    withSavedDevice,
} from 'features/attendance/devices/deviceList.model';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

const device = (id: string, over: Partial<AttendanceDevice> = {}): AttendanceDevice => ({
    id,
    name: `Device ${id}`,
    serial_number: `SN-${id}`,
    mac_address: `MAC-${id}`,
    wifi_ssid: 'office',
    wifi_password: 'secret',
    timezone: 'Asia/Kolkata',
    ...over,
});

describe('devices while Undo shows', () => {
    it('shows a new device at once and drops it on Undo', () => {
        const temp = device('temp_device_1', { serial_number: 'SN-9', mac_address: 'MAC-9' });
        const shown = withPendingDevice([device('a')], { kind: 'show', device: temp });
        expect(shown.map((d) => d.id)).toEqual(['a', 'temp_device_1']);
        expect(withPendingDevice(shown, { kind: 'drop', id: temp.id }).map((d) => d.id)).toEqual(['a']);
    });

    it('shows an edit at once and puts the old values back on Undo', () => {
        const old = device('a');
        const edited = { ...old, name: 'Renamed' };
        const shown = withPendingDevice([old], { kind: 'show', device: edited });
        expect(shown[0]!.name).toBe('Renamed');
        expect(withPendingDevice(shown, { kind: 'restore', device: old })[0]).toBe(old);
    });

    it('swaps the temporary device for the saved one in the same place', () => {
        const list = [device('a'), device('temp_device_1'), device('b')];
        expect(withSavedDevice(list, device('real'), 'temp_device_1').map((d) => d.id)).toEqual(['a', 'real', 'b']);
    });

    it('lets the live update replace its temporary twin instead of adding a second card', () => {
        const temp = device('temp_device_1', { serial_number: 'SN-9', mac_address: 'MAC-9' });
        const created = device('real', { serial_number: 'SN-9', mac_address: 'MAC-9' });
        const afterEvent = withCreatedDevice([device('a'), temp], created);
        expect(afterEvent.map((d) => d.id)).toEqual(['a', 'real']);
        expect(withSavedDevice(afterEvent, created, 'temp_device_1').map((d) => d.id)).toEqual(['a', 'real']);
    });

    it('shows temporary, saved, and restored devices in alphabetical order', () => {
        const list = [device('a', { name: 'Alpha' }), device('z', { name: 'Zulu' })];
        const temp = device('temp_device_1', { name: 'Middle' });
        const pending = withPendingDevice(list, { kind: 'show', device: temp });
        expect(sortDevicesByName(pending).map(({ name }) => name)).toEqual(['Alpha', 'Middle', 'Zulu']);

        const saved = device('m', { name: 'Middle' });
        expect(sortDevicesByName(withSavedDevice(pending, saved, temp.id)).map(({ id }) => id)).toEqual([
            'a',
            'm',
            'z',
        ]);
        const renamed = withSavedDevice(list, device('z', { name: 'First' }));
        expect(sortDevicesByName(withPendingDevice(renamed, { kind: 'restore', device: list[1]! }))).toEqual(list);
    });

    it('adds a device made on another phone at the end', () => {
        expect(withCreatedDevice([device('a')], device('b')).map((d) => d.id)).toEqual(['a', 'b']);
    });
});
