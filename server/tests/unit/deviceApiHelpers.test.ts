import { describe, expect, it } from 'vitest';
import { sortDevicesByName } from 'util/deviceOrder';
import { firstPunchIndexes, punchRejection } from 'modules/attendance/devices/devices.punches';
import { readBearerToken } from 'modules/attendance/devices/devices.token';
import { iPunchBatch } from 'modules/attendance/devices/devices.validation';

const punch = (status: 'IN' | 'OUT' = 'IN', checked_at = '2031-03-01T09:00:00') => ({
    employee_id: 'cemployee0000000000000000',
    status,
    checked_at,
});

describe('device name order', () => {
    it('sorts with localeCompare, then id, and reverses for DSC', () => {
        const rows = [
            { id: 'b', name: 'beta' },
            { id: 'z', name: 'Zebra' },
            { id: 'a2', name: 'apple' },
            { id: 'a1', name: 'apple' },
        ];
        expect(sortDevicesByName(rows).map(({ id }) => id)).toEqual(['a1', 'a2', 'b', 'z']);
        expect(sortDevicesByName(rows, 'DSC').map(({ id }) => id)).toEqual(['z', 'b', 'a2', 'a1']);
        expect(rows[0]!.id).toBe('b');
    });
});

describe('device punches', () => {
    it('points every identical punch at its first index', () => {
        const at = (iso: string, status: 'IN' | 'OUT' = 'IN', employee_id = 'e1') => ({
            employee_id,
            status,
            checked_at: new Date(iso),
        });
        expect(
            firstPunchIndexes([
                at('2031-03-01T03:30:00Z'),
                at('2031-03-01T03:30:00Z', 'OUT'),
                at('2031-03-01T03:30:00.000Z'),
                at('2031-03-01T03:30:00Z', 'IN', 'e2'),
                at('2031-03-01T03:30:00Z', 'OUT'),
            ]),
        ).toEqual([0, 1, 0, 3, 1]);
    });

    it('names why a punch is rejected', () => {
        expect(punchRejection(undefined)).toBe('Employee no longer exists.');
        expect(punchRejection({ deleted_at: new Date() })).toBe('Employee account is deactivated.');
        expect(punchRejection({ deleted_at: null })).toBeNull();
    });

    it('accepts 1 to 100 naive punches with an IN or OUT status', () => {
        const entry = punch('OUT');
        expect(iPunchBatch.schema.safeParse([entry]).success).toBe(true);
        expect(iPunchBatch.schema.safeParse([{ ...entry, status: 'BREAK' }]).success).toBe(false);
        expect(iPunchBatch.schema.safeParse([{ ...entry, checked_at: '2031-03-01T09:00:00+05:30' }]).success).toBe(
            false,
        );
        expect(iPunchBatch.schema.safeParse([]).success).toBe(false);
        expect(iPunchBatch.schema.safeParse(Array.from({ length: 101 }, () => entry)).success).toBe(false);
    });
});

describe('bearer tokens', () => {
    it('reads only a well-formed bearer header', () => {
        expect(readBearerToken('Bearer abc.def')).toBe('abc.def');
        expect(readBearerToken('bearer   abc')).toBe('abc');
        expect(readBearerToken('Basic abc')).toBeNull();
        expect(readBearerToken('Bearer')).toBeNull();
        expect(readBearerToken(undefined)).toBeNull();
    });
});
