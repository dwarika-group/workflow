import { afterEach, describe, expect, it } from 'vitest';
import {
    applyDeviceActivities,
    clearDeviceActivities,
    forgetDeviceActivity,
    keepDeviceActivities,
    mergeDeviceActivities,
    readDeviceActivity,
    subscribeDeviceActivities,
} from 'features/attendance/devices/devicePresence';
import type { PresenceActivity } from 'utils/presence';

const at = Date.parse('2026-12-25T10:00:00.000Z') / 1000;
const activity = (connected: boolean, activeAt: number | null, snapshotAt: number): PresenceActivity => ({
    status: activeAt !== null && snapshotAt - activeAt <= 300 ? 'ONLINE' : connected ? 'IDLE' : 'OFFLINE',
    active_at: activeAt,
    connected,
    at: snapshotAt,
});
const device = (id: string, value?: PresenceActivity) => ({ id, name: id, activity: value });

afterEach(clearDeviceActivities);

describe('device presence store', () => {
    it('keeps the newer connection state and the latest activity', () => {
        applyDeviceActivities([{ id: 'a', activity: activity(true, at, at) }]);
        applyDeviceActivities([{ id: 'a', activity: activity(false, at - 600, at + 60) }]);
        expect(readDeviceActivity('a')).toMatchObject({ connected: false, active_at: at, at: at + 60 });
    });

    it('notifies only when an entry changes and leaves other entries untouched', () => {
        let calls = 0;
        const stop = subscribeDeviceActivities(() => calls++);
        const first = activity(true, null, at);
        applyDeviceActivities([{ id: 'a', activity: first }]);
        applyDeviceActivities([{ id: 'a', activity: { ...first } }]);
        applyDeviceActivities([{ id: 'b', activity: activity(false, null, at) }]);
        expect(calls).toBe(2);
        expect(readDeviceActivity('a')).toBe(first);
        stop();
    });

    it('ignores malformed snapshots and forgets removed devices', () => {
        applyDeviceActivities([{ id: 'a', activity: { status: 'ONLINE' } as unknown as PresenceActivity }]);
        expect(readDeviceActivity('a')).toBeUndefined();
        applyDeviceActivities([{ id: 'a', activity: activity(true, null, at) }]);
        forgetDeviceActivity('a');
        expect(readDeviceActivity('a')).toBeUndefined();
    });
});

describe('stored device activity', () => {
    it('keeps the previous activity when a write omits it', () => {
        const live = activity(true, at, at);
        const previous = [device('a', live), device('b')];
        const next = keepDeviceActivities(previous, [device('a'), device('b')]);
        expect(next[0]!.activity).toBe(live);
        expect(next[1]!.activity).toBeUndefined();
    });

    it('returns the same list when nothing changes', () => {
        const list = [device('a', activity(true, at, at + 60))];
        expect(keepDeviceActivities(list, list)).toBe(list);
        expect(mergeDeviceActivities(list, [{ id: 'a', activity: activity(true, at, at) }])).toBe(list);
        expect(mergeDeviceActivities(list, [{ id: 'unknown', activity: activity(true, at, at) }])).toBe(list);
    });

    it('applies a newer socket snapshot to a known device', () => {
        const list = [device('a', activity(true, at, at))];
        const next = mergeDeviceActivities(list, [{ id: 'a', activity: activity(false, at, at + 60) }]);
        expect(next[0]!.activity).toMatchObject({ connected: false, at: at + 60 });
    });
});
