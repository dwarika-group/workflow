export type Presence = 'online' | 'idle' | 'offline';
export type PresenceStatus = 'ONLINE' | 'IDLE' | 'OFFLINE';

export interface PresenceActivity {
    status: PresenceStatus;
    active_at: number | null;
    connected: boolean;
    at: number;
}

export interface PresenceDetails {
    status: Presence;
    label: string;
}

export const PRESENCE_REFRESH_MS = 60_000;
export const ONLINE_WINDOW_MS = 5 * 60_000;
export const PRESENCE_COLORS = { online: 'success.main', idle: 'warning.main', offline: 'offline.main' } as const;
export const OFFLINE_PRESENCE: PresenceDetails = { status: 'offline', label: 'Offline' };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const OFFLINE_DURATION_UNITS = [
    ['decade', 365.25 * 10 * DAY],
    ['year', 365.25 * DAY],
    ['month', (365.25 / 12) * DAY],
    ['fortnight', 14 * DAY],
    ['week', 7 * DAY],
    ['day', DAY],
    ['hour', HOUR],
    ['minute', MINUTE],
    ['second', SECOND],
] as const;

const activeAt = (activity: PresenceActivity | undefined): number | null =>
    activity && activity.active_at !== null && Number.isFinite(activity.active_at) ? activity.active_at * SECOND : null;

export function getPresence(activity: PresenceActivity | undefined, now: number): Presence {
    const active = activeAt(activity);
    if (active !== null && now - active <= ONLINE_WINDOW_MS) return 'online';
    return activity?.connected ? 'idle' : 'offline';
}

export function getPresenceLabel(activity: PresenceActivity | undefined, now: number): string {
    const presence = getPresence(activity, now);
    if (presence === 'online') return 'Online';
    if (presence === 'idle') return 'Idle';
    const active = activeAt(activity);
    if (active === null) return 'Offline';
    const elapsed = Math.max(0, now - active);
    const [unit, duration] =
        OFFLINE_DURATION_UNITS.find(([, size]) => elapsed >= size) ??
        OFFLINE_DURATION_UNITS[OFFLINE_DURATION_UNITS.length - 1];
    const count = Math.floor(elapsed / duration);
    return `Offline: since ${count} ${unit}${count === 1 ? '' : 's'}`;
}

export const getPresenceDetails = (activity: PresenceActivity | undefined, now: number): PresenceDetails => ({
    status: getPresence(activity, now),
    label: getPresenceLabel(activity, now),
});

const STATUS_BY_PRESENCE = { online: 'ONLINE', idle: 'IDLE', offline: 'OFFLINE' } as const;

const snapshotStatus = (active_at: number | null, connected: boolean, at: number): PresenceStatus =>
    STATUS_BY_PRESENCE[getPresence({ status: 'OFFLINE', active_at, connected, at }, at * SECOND)];

const sameActivity = (a: PresenceActivity, b: PresenceActivity) =>
    a.status === b.status && a.active_at === b.active_at && a.connected === b.connected && a.at === b.at;

const isPresenceActivity = (activity: PresenceActivity | undefined): activity is PresenceActivity =>
    !!activity &&
    Number.isFinite(activity.at) &&
    typeof activity.connected === 'boolean' &&
    (activity.active_at === null || Number.isFinite(activity.active_at));

export function latestActivity(
    current: PresenceActivity | undefined,
    incoming: PresenceActivity | undefined,
): PresenceActivity | undefined {
    if (!isPresenceActivity(incoming)) return isPresenceActivity(current) ? current : undefined;
    if (!isPresenceActivity(current)) return incoming;
    const connected = (incoming.at >= current.at ? incoming : current).connected;
    const active_at =
        current.active_at === null ? incoming.active_at : Math.max(current.active_at, incoming.active_at ?? -Infinity);
    const at = Math.max(current.at, incoming.at);
    const merged: PresenceActivity = { status: snapshotStatus(active_at, connected, at), active_at, connected, at };
    if (sameActivity(merged, current)) return current;
    if (sameActivity(merged, incoming)) return incoming;
    return merged;
}
