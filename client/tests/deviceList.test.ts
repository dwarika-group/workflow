import { describe, it, expect } from 'vitest';
import {
    matchesDevice,
    mergeDeviceSearchResults,
    sortDevicesByName,
} from 'features/attendance/devices/deviceList.model';
import { searchKeywords } from 'utils/searchKeywords';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

const device = (id: string, over: Partial<AttendanceDevice> = {}): AttendanceDevice => ({
    id,
    name: `Device ${id}`,
    timezone: 'Asia/Kolkata',
    status: 'ENABLED',
    created_at: '2026-12-01T06:30:00.000Z',
    ...over,
});

describe('device list order', () => {
    it('sorts temporary and saved devices by name, then id', () => {
        const list = [
            device('z', { name: 'Zulu' }),
            device('temp_device_1', { name: 'Middle' }),
            device('b', { name: 'Alpha' }),
            device('a', { name: 'Alpha' }),
        ];
        expect(sortDevicesByName(list).map(({ id }) => id)).toEqual(['a', 'b', 'temp_device_1', 'z']);
        expect(sortDevicesByName(list, 'ASC').map(({ id }) => id)).toEqual(['a', 'b', 'temp_device_1', 'z']);
    });

    it('sorts Z to A, then id descending, for DSC', () => {
        const list = [
            device('b', { name: 'Alpha' }),
            device('z', { name: 'Zulu' }),
            device('a', { name: 'Alpha' }),
            device('temp_device_1', { name: 'Middle' }),
        ];
        expect(sortDevicesByName(list, 'DSC').map(({ id }) => id)).toEqual(['z', 'temp_device_1', 'b', 'a']);
    });
});

describe('device search', () => {
    const gate = device('a', { name: 'Front Gate' });
    const matches = (query: string) => matchesDevice(gate, searchKeywords(query));

    it('matches the name, timezone and country shown on the card', () => {
        expect(matches('front')).toBe(true);
        expect(matches('kolkata')).toBe(true);
        expect(matches('india')).toBe(true);
    });

    it('matches the created date in the card and long forms', () => {
        expect(matches('Dec 1, 2026')).toBe(true);
        expect(matches('tuesday december')).toBe(true);
        expect(matches('01/12/2026')).toBe(true);
    });

    it('matches the shared date forms the server search uses', () => {
        expect(matches('tue dec 1, 2026')).toBe(true);
        expect(matches('2026-12-01')).toBe(true);
        expect(matches('01/12')).toBe(true);
        expect(matches('12')).toBe(true);
        expect(matches('02/12/2026')).toBe(false);
    });

    it('matches the time zone with spaces and the Other country for UTC', () => {
        expect(matches('asia kolkata')).toBe(true);
        expect(matchesDevice(device('u', { name: 'Gate', timezone: 'UTC' }), searchKeywords('other'))).toBe(true);
    });

    it('does not match text the card never shows', () => {
        expect(matches('warehouse')).toBe(false);
    });
});

describe('device name order', () => {
    it('sorts mixed-case names with localeCompare like the server', () => {
        const list = [device('1', { name: 'Zebra' }), device('2', { name: 'apple' }), device('3', { name: 'beta' })];
        expect(sortDevicesByName(list, 'ASC').map(({ name }) => name)).toEqual(['apple', 'beta', 'Zebra']);
        expect(sortDevicesByName(list, 'DSC').map(({ name }) => name)).toEqual(['Zebra', 'beta', 'apple']);
    });
});

describe('device search results', () => {
    const terms = searchKeywords('gate');
    const saved = [device('b', { name: 'Back gate' }), device('f', { name: 'Front gate' })];

    it('adds matching temporary devices and keeps the server rows', () => {
        const local = [
            ...saved,
            device('temp_device_1', { name: 'Side gate' }),
            device('temp_device_2', { name: 'Warehouse' }),
            device('x', { name: 'Gate not in results' }),
        ];
        expect(mergeDeviceSearchResults(saved, local, terms, 'ASC').map(({ id }) => id)).toEqual([
            'b',
            'f',
            'temp_device_1',
        ]);
        expect(mergeDeviceSearchResults(saved, local, terms, 'DSC').map(({ id }) => id)).toEqual([
            'temp_device_1',
            'f',
            'b',
        ]);
    });

    it('never repeats a temporary device the results already hold', () => {
        const temp = device('temp_device_1', { name: 'Side gate' });
        expect(mergeDeviceSearchResults([...saved, temp], [temp], terms, 'ASC')).toHaveLength(3);
    });

    it('returns the results unchanged in order when nothing is pending', () => {
        expect(mergeDeviceSearchResults(saved, saved, terms, 'ASC')).toEqual(saved);
    });
});
