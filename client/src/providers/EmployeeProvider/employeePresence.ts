import type { Employee } from './EmployeeProvider.types';

export type EmployeePresence = 'online' | 'idle' | 'offline';
export type EmployeeActivityStatus = 'ONLINE' | 'IDLE' | 'OFFLINE';

export interface EmployeeActivity {
    status: EmployeeActivityStatus;
    expires_at: number | null;
}

export const PRESENCE_REFRESH_MS = 60_000;

export function getEmployeePresence(activity: EmployeeActivity | undefined, now: number): EmployeePresence {
    if (!activity || activity.expires_at === null || !Number.isFinite(activity.expires_at)) return 'offline';
    const expiresAt = activity.expires_at * 1000;
    if (activity.status === 'ONLINE') {
        if (now <= expiresAt) return 'online';
        if (now <= expiresAt + 10 * PRESENCE_REFRESH_MS) return 'idle';
    }
    if (activity.status === 'IDLE' && now <= expiresAt) return 'idle';
    return 'offline';
}

function activityTime(activity: EmployeeActivity | undefined): number {
    if (!activity || activity.expires_at === null || !Number.isFinite(activity.expires_at)) return -Infinity;
    return activity.expires_at - (activity.status === 'ONLINE' ? 300 : 900);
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
