import { matchesChecklistSearch, searchKeywords } from 'utils/searchKeywords';
import { describe, expect, it } from 'vitest';
import {
    applyEmployeeActivities,
    getEmployeePresence,
    getEmployeePresenceLabel,
    latestEmployeeActivity,
    preserveEmployeeActivities,
} from 'providers/EmployeeProvider/employeePresence';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import type { Employee } from 'providers/EmployeeProvider';

const at = Date.parse('2026-11-18T10:00:00.000Z');
const presence = (status: EmployeeActivity['status'], lastActivity = at): EmployeeActivity => ({
    status,
    expires_at: lastActivity / 1000 + (status === 'ONLINE' ? 300 : 900),
});

describe('employee presence tooltip', () => {
    it('keeps online and idle labels concise and missing activity honest', () => {
        expect(getEmployeePresenceLabel(presence('ONLINE'), at)).toBe('Online');
        expect(getEmployeePresenceLabel(presence('IDLE'), at + 10 * 60_000)).toBe('Idle');
        expect(getEmployeePresenceLabel(undefined, at)).toBe('Offline');
        expect(getEmployeePresenceLabel({ status: 'OFFLINE', expires_at: null }, at)).toBe('Offline');
    });

    it.each(['ONLINE', 'IDLE', 'OFFLINE'] as const)(
        'measures offline duration from the same cutoff for a %s snapshot',
        (status) => {
            expect(getEmployeePresenceLabel(presence(status), at + 15 * 60_000 + 5_000)).toBe(
                'Offline: since 5 seconds',
            );
        },
    );

    it.each([
        ['second', 1_000],
        ['minute', 60_000],
        ['hour', 3_600_000],
        ['day', 86_400_000],
        ['week', 7 * 86_400_000],
        ['fortnight', 14 * 86_400_000],
        ['month', (365.25 / 12) * 86_400_000],
        ['year', 365.25 * 86_400_000],
        ['decade', 365.25 * 10 * 86_400_000],
    ] as const)('uses singular and plural %s units', (unit, duration) => {
        const activity = { status: 'OFFLINE', expires_at: at / 1000 } as const;
        expect(getEmployeePresenceLabel(activity, at + duration)).toBe(`Offline: since 1 ${unit}`);
        // Three seconds/hours/days/weeks/months/years and two decades remain in their original unit.
        const count = unit === 'decade' ? 2 : unit === 'week' ? 1 : unit === 'fortnight' ? 1 : 3;
        const label = getEmployeePresenceLabel(activity, at + duration * count);
        expect(label).toBe(`Offline: since ${count} ${unit}${count === 1 ? '' : 's'}`);
    });

    it('never reports negative offline duration for a future server cutoff', () => {
        expect(getEmployeePresenceLabel(presence('OFFLINE'), at)).toBe('Offline: since 0 seconds');
    });
});
const employee = (id: string, activity?: EmployeeActivity): Employee => ({
    id,
    name: id,
    phone_code: '+91',
    phone: '1234567890',
    permissions: [],
    activity,
});

describe('employee presence expiration', () => {
    it.each([
        [0, 'online'],
        [5 * 60_000, 'online'],
        [5 * 60_000 + 1, 'idle'],
        [15 * 60_000, 'idle'],
        [15 * 60_000 + 1, 'offline'],
    ] as const)('ages an online snapshot after %i ms to %s even without more socket messages', (elapsed, status) => {
        expect(getEmployeePresence(presence('ONLINE'), at + elapsed)).toBe(status);
    });

    it('ages an idle snapshot at its expiry without going back online', () => {
        expect(getEmployeePresence(presence('IDLE'), at)).toBe('idle');
        expect(getEmployeePresence(presence('IDLE'), at + 15 * 60_000)).toBe('idle');
        expect(getEmployeePresence(presence('IDLE'), at + 15 * 60_000 + 1)).toBe('offline');
    });

    it('extends Idle after genuine interaction without extending or shortening the Online window', () => {
        const at = Date.now();
        const current = presence('ONLINE', at);
        const next = latestEmployeeActivity(current, presence('IDLE', at + 120_000));
        expect(next?.expires_at).toBe(current.expires_at);
        expect(getEmployeePresence(next, at + 5 * 60_000)).toBe('online');
        expect(getEmployeePresence(next, at + 16 * 60_000)).toBe('idle');
        expect(getEmployeePresence(next, at + 18 * 60_000)).toBe('offline');
    });

    it('uses the later API expiry when an older Offline cutoff is longer', () => {
        const at = Date.now();
        const current = { ...presence('ONLINE', at), offline_at: at / 1000 + 17 * 60 };
        const next = latestEmployeeActivity(current, presence('ONLINE', at + 60_000));
        expect(next?.expires_at).toBe(at / 1000 + 6 * 60);
        expect(next?.offline_at).toBe(current.offline_at);
    });

    it('shows missing activity, invalid expiry, and offline snapshots as offline', () => {
        expect(getEmployeePresence(undefined, at)).toBe('offline');
        expect(getEmployeePresence({ status: 'OFFLINE', expires_at: null }, at)).toBe('offline');
        expect(getEmployeePresence({ status: 'ONLINE', expires_at: NaN }, at)).toBe('offline');
        expect(getEmployeePresence(presence('OFFLINE'), at)).toBe('offline');
    });
});

describe('central employee activity updates', () => {
    it('keeps a newer socket activity when a stale HTTP response arrives', () => {
        const live = employee('a', presence('ONLINE', at + 60_000));
        const delayed = { ...employee('a', presence('ONLINE')), name: 'Fresh profile fields' };
        expect(preserveEmployeeActivities([live], [delayed])).toEqual([{ ...delayed, activity: live.activity }]);
    });

    it('does not regress a status for the same last activity', () => {
        const idle = presence('IDLE');
        const offline = presence('OFFLINE');
        expect(latestEmployeeActivity(idle, presence('ONLINE'))).toBe(idle);
        expect(latestEmployeeActivity(offline, presence('IDLE'))).toBe(offline);
        expect(latestEmployeeActivity(idle, offline)).toBe(offline);
    });

    it('accepts renewed online activity even though its expiry is earlier than the old idle expiry', () => {
        const renewed = presence('ONLINE', at + 60_000);
        for (const status of ['IDLE', 'OFFLINE'] as const) {
            const current = presence(status);
            expect(renewed.expires_at).toBeLessThan(current.expires_at!);
            expect(latestEmployeeActivity(current, renewed)).toBe(renewed);
        }
    });

    it('does not erase activity when a partial profile update omits it', () => {
        const current = employee('a', presence('ONLINE'));
        expect(preserveEmployeeActivities([current], [employee('a')])[0]!.activity).toBe(current.activity);
    });

    it('updates only known employees, preserving all their profile fields', () => {
        const current = [employee('a'), employee('b')];
        const activity = presence('ONLINE');
        const next = applyEmployeeActivities(current, [
            { id: 'a', activity },
            { id: 'unknown', activity },
        ]);
        expect(next).toEqual([{ ...current[0], activity }, current[1]]);
        expect(next[1]).toBe(current[1]);
        expect(current[0]!.activity).toBeUndefined();
    });

    it('avoids replacing employee objects for repeated or stale snapshots', () => {
        const current = [employee('a', presence('ONLINE', at + 60_000))];
        expect(applyEmployeeActivities(current, [{ id: 'a', activity: presence('ONLINE') }])).toBe(current);
        expect(applyEmployeeActivities(current, [{ id: 'a', activity: { ...current[0]!.activity! } }])).toBe(current);
    });
});

it('matches either status in an employee search and keeps a quoted phrase together', () => {
    const match = (query: string, label: string) => matchesChecklistSearch(searchKeywords(query), [label], 'any');
    expect(match('online idle', 'Online')).toBe(true);
    expect(match('online idle', 'Idle')).toBe(true);
    expect(match('online idle', 'Offline: since 5 days')).toBe(false);
    expect(match('"online idle"', 'Online')).toBe(false);
    expect(match('"5 days" idle', 'Offline: since 5 days')).toBe(true);
});
