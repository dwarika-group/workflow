import { latestActivity } from 'utils/presence';
import type { PresenceActivity } from 'utils/presence';

export interface DeviceActivityUpdate {
    id: string;
    activity: PresenceActivity;
}

let activities: ReadonlyMap<string, PresenceActivity> = new Map();
const listeners = new Set<() => void>();

const publish = (next: ReadonlyMap<string, PresenceActivity>) => {
    activities = next;
    listeners.forEach((listener) => listener());
};

export const subscribeDeviceActivities = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

export const readDeviceActivity = (deviceId: string): PresenceActivity | undefined => activities.get(deviceId);

export function applyDeviceActivities(updates: readonly { id: string; activity?: PresenceActivity }[]): void {
    let next: Map<string, PresenceActivity> | undefined;
    for (const { id, activity } of updates) {
        const current = (next ?? activities).get(id);
        const merged = latestActivity(current, activity);
        if (!merged || merged === current) continue;
        next ??= new Map(activities);
        next.set(id, merged);
    }
    if (next) publish(next);
}

export function forgetDeviceActivity(deviceId: string): void {
    if (!activities.has(deviceId)) return;
    const next = new Map(activities);
    next.delete(deviceId);
    publish(next);
}

export function clearDeviceActivities(): void {
    if (activities.size) publish(new Map());
}

export function keepDeviceActivities<T extends { id: string; activity?: PresenceActivity }>(
    previous: readonly T[],
    incoming: T[],
): T[] {
    if (previous === incoming || previous.length === 0) return incoming;
    const byId = new Map(previous.map((device) => [device.id, device]));
    let changed = false;
    const next = incoming.map((device) => {
        const activity = latestActivity(byId.get(device.id)?.activity, device.activity);
        if (activity === device.activity) return device;
        changed = true;
        return { ...device, activity };
    });
    return changed ? next : incoming;
}

export function mergeDeviceActivities<T extends { id: string; activity?: PresenceActivity }>(
    devices: T[],
    updates: readonly DeviceActivityUpdate[],
): T[] {
    const byId = new Map(updates.map((update) => [update.id, update.activity]));
    let changed = false;
    const next = devices.map((device) => {
        if (!byId.has(device.id)) return device;
        const activity = latestActivity(device.activity, byId.get(device.id));
        if (activity === device.activity) return device;
        changed = true;
        return { ...device, activity };
    });
    return changed ? next : devices;
}
