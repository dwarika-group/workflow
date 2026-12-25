import { matchesSearchFields, searchKeywords } from 'utils/searchKeywords';
import { describe, expect, it } from 'vitest';
import { applyEmployeeActivities, preserveEmployeeActivities } from 'providers/EmployeeProvider/employeePresence';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import type { Employee } from 'providers/EmployeeProvider';
import { getPresence, getPresenceLabel, latestActivity } from 'utils/presence';

const at = Date.parse('2026-11-18T10:00:00.000Z');
const presence = (
    status: EmployeeActivity['status'],
    activeAt: number | null = at,
    connected = status !== 'OFFLINE',
    snapshotAt = activeAt ?? at,
): EmployeeActivity => ({
    status,
    active_at: activeAt === null ? null : activeAt / 1000,
    connected,
    at: snapshotAt / 1000,
});

describe('presence tooltip', () => {
    it('keeps online and idle labels concise and missing activity honest', () => {
        expect(getPresenceLabel(presence('ONLINE'), at)).toBe('Online');
        expect(getPresenceLabel(presence('IDLE'), at + 10 * 60_000)).toBe('Idle');
        expect(getPresenceLabel(undefined, at)).toBe('Offline');
        expect(getPresenceLabel(presence('OFFLINE', null), at)).toBe('Offline');
    });

    it('counts the offline duration from the last activity', () => {
        expect(getPresenceLabel(presence('OFFLINE'), at + 5 * 60_000 + 5_000)).toBe('Offline: since 5 minutes');
    });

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
        const activity = presence('OFFLINE', at - 10 * 60_000);
        const offlineAt = at - 10 * 60_000;
        if (duration > 10 * 60_000) {
            expect(getPresenceLabel(activity, offlineAt + duration)).toBe(`Offline: since 1 ${unit}`);
        }
        const count = unit === 'decade' ? 2 : unit === 'week' ? 1 : unit === 'fortnight' ? 1 : 3;
        if (duration * count > 5 * 60_000) {
            const label = getPresenceLabel(activity, offlineAt + duration * count);
            expect(label).toBe(`Offline: since ${count} ${unit}${count === 1 ? '' : 's'}`);
        }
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

describe('presence rules', () => {
    it.each([
        [0, true, 'online'],
        [5 * 60_000, false, 'online'],
        [5 * 60_000 + 1, true, 'idle'],
        [5 * 60_000 + 1, false, 'offline'],
        [3 * 86_400_000, true, 'idle'],
    ] as const)('activity %i ms ago with connected=%s is %s', (elapsed, connected, status) => {
        expect(getPresence(presence('ONLINE', at, connected), at + elapsed)).toBe(status);
    });

    it('shows a connected socket without activity as idle and a disconnected one as offline', () => {
        expect(getPresence(presence('IDLE', null, true), at)).toBe('idle');
        expect(getPresence(presence('OFFLINE', null, false), at)).toBe('offline');
        expect(getPresence(undefined, at)).toBe('offline');
    });
});

describe('central employee activity updates', () => {
    it('keeps a newer socket activity when a stale HTTP response arrives', () => {
        const live = employee('a', presence('ONLINE', at + 60_000));
        const delayed = { ...employee('a', presence('ONLINE')), name: 'Fresh profile fields' };
        expect(preserveEmployeeActivities([live], [delayed])).toEqual([{ ...delayed, activity: live.activity }]);
    });

    it('takes the connection state from the newer snapshot and the latest activity from either', () => {
        const disconnected = presence('OFFLINE', at, false, at + 120_000);
        const staleConnected = presence('ONLINE', at + 60_000, true, at + 60_000);
        const merged = latestActivity(disconnected, staleConnected);
        expect(merged).toEqual({
            status: 'ONLINE',
            active_at: (at + 60_000) / 1000,
            connected: false,
            at: (at + 120_000) / 1000,
        });
    });

    it('replaces a cached snapshot that is not in the current shape', () => {
        const cached = { status: 'ONLINE', expires_at: at / 1000 + 300 } as unknown as EmployeeActivity;
        const live = presence('IDLE', at, true, at + 60_000);
        expect(latestActivity(cached, live)).toBe(live);
        expect(latestActivity(live, cached)).toBe(live);
        expect(latestActivity(cached, undefined)).toBeUndefined();
    });

    it('returns the current snapshot when nothing changes', () => {
        const current = presence('IDLE', null, true, at + 60_000);
        expect(latestActivity(current, presence('IDLE', null, true, at))).toBe(current);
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
    const match = (query: string, label: string) => matchesSearchFields(searchKeywords(query), [label]);
    expect(match('online idle', 'Online')).toBe(true);
    expect(match('online idle', 'Idle')).toBe(true);
    expect(match('online idle', 'Offline: since 5 days')).toBe(false);
    expect(match('"online idle"', 'Online')).toBe(false);
    expect(match('"5 days" idle', 'Offline: since 5 days')).toBe(true);
});
