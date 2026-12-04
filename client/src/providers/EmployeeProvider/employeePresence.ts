import type { Employee } from './EmployeeProvider.types';

export type EmployeePresence = 'online' | 'idle' | 'offline';
export type EmployeeActivityStatus = 'ONLINE' | 'IDLE' | 'OFFLINE';

export interface EmployeeActivity {
    status: EmployeeActivityStatus;
    expires_at: number | null;
    offline_at?: number;
}

export const PRESENCE_REFRESH_MS = 60_000;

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

export function getEmployeePresence(activity: EmployeeActivity | undefined, now: number): EmployeePresence {
    if (!activity || activity.expires_at === null || !Number.isFinite(activity.expires_at)) return 'offline';
    const expiresAt = activity.expires_at * 1000;
    if (activity.status === 'ONLINE') {
        if (now <= expiresAt) return 'online';
        if (now <= (activity.offline_at ?? activity.expires_at + 600) * SECOND) return 'idle';
    }
    if (activity.status === 'IDLE' && now <= expiresAt) return 'idle';
    return 'offline';
}

export function getEmployeePresenceLabel(activity: EmployeeActivity | undefined, now: number): string {
    const presence = getEmployeePresence(activity, now);
    if (presence === 'online') return 'Online';
    if (presence === 'idle') return 'Idle';
    if (!activity || activity.expires_at === null || !Number.isFinite(activity.expires_at)) return 'Offline';

    // ONLINE expires after five minutes; its offline cutoff is ten minutes later.
    // IDLE and OFFLINE snapshots already carry the fifteen-minute cutoff.
    const offlineAt = (activity.offline_at ?? activity.expires_at + (activity.status === 'ONLINE' ? 600 : 0)) * SECOND;
    const elapsed = Math.max(0, now - offlineAt);
    const [unit, duration] =
        OFFLINE_DURATION_UNITS.find(([, size]) => elapsed >= size) ??
        OFFLINE_DURATION_UNITS[OFFLINE_DURATION_UNITS.length - 1];
    const count = Math.floor(elapsed / duration);
    return `Offline: since ${count} ${unit}${count === 1 ? '' : 's'}`;
}

function activityTime(activity: EmployeeActivity | undefined): number {
    if (!activity || activity.expires_at === null || !Number.isFinite(activity.expires_at)) return -Infinity;
    return Math.max(
        activity.expires_at - (activity.status === 'ONLINE' ? 300 : 900),
        (activity.offline_at ?? -Infinity) - 900,
    );
}

const STATUS_ORDER = { ONLINE: 0, IDLE: 1, OFFLINE: 2 } as const;

// A slower list/detail response must not replace a newer socket timestamp.
export function latestEmployeeActivity(
    current: EmployeeActivity | undefined,
    incoming: EmployeeActivity | undefined,
): EmployeeActivity | undefined {
    if (!current) return incoming;
    if (!incoming) return current;
    const currentTime = activityTime(current);
    const incomingTime = activityTime(incoming);
    const currentOnlineUntil = current.status === 'ONLINE' ? (current.expires_at ?? -Infinity) : -Infinity;
    const incomingOnlineUntil = incoming.status === 'ONLINE' ? (incoming.expires_at ?? -Infinity) : -Infinity;
    if (Math.max(currentOnlineUntil, incomingOnlineUntil) >= Date.now() / SECOND) {
        const [online, other] = incomingOnlineUntil >= currentOnlineUntil ? [incoming, current] : [current, incoming];
        const cutoff = (activity: EmployeeActivity) =>
            activity.offline_at ?? (activity.expires_at ?? -Infinity) + (activity.status === 'ONLINE' ? 600 : 0);
        const otherCutoff = cutoff(other);
        return otherCutoff > cutoff(online) ? { ...online, offline_at: otherCutoff } : online;
    }
    if (currentTime > incomingTime) return current;
    if (currentTime === incomingTime && STATUS_ORDER[current.status] >= STATUS_ORDER[incoming.status]) {
        return current;
    }
    return incoming;
}

export function preserveEmployeeActivities(previous: Employee[], incoming: Employee[]): Employee[] {
    if (previous === incoming || previous.length === 0) return incoming;
    const byId = new Map(previous.map((employee) => [employee.id, employee]));
    return incoming.map((employee) => {
        const activity = latestEmployeeActivity(byId.get(employee.id)?.activity, employee.activity);
        return activity === employee.activity ? employee : { ...employee, activity };
    });
}

export interface EmployeeActivityUpdate {
    id: string;
    activity: EmployeeActivity;
}

export function applyEmployeeActivities(employees: Employee[], updates: EmployeeActivityUpdate[]): Employee[] {
    const byId = new Map(updates.map((employee) => [employee.id, employee]));
    let changed = false;
    const next = employees.map((employee) => {
        const update = byId.get(employee.id);
        if (!update) return employee;
        const activity = latestEmployeeActivity(employee.activity, update.activity);
        if (activity === employee.activity) return employee;
        changed = true;
        return { ...employee, activity };
    });
    return changed ? next : employees;
}
