import { useMemo, useSyncExternalStore } from 'react';
import { usePresenceClock } from 'hooks/usePresenceClock';
import { getPresenceDetails, latestActivity } from 'utils/presence';
import type { PresenceActivity, PresenceDetails } from 'utils/presence';
import { readDeviceActivity, subscribeDeviceActivities } from './devicePresence';

export function useDevicePresence(deviceId: string, stored: PresenceActivity | undefined): PresenceDetails {
    const live = useSyncExternalStore(subscribeDeviceActivities, () => readDeviceActivity(deviceId));
    const now = usePresenceClock();
    const activity = latestActivity(stored, live);
    return useMemo(() => getPresenceDetails(activity, now), [activity, now]);
}

export function useDeviceConnected(deviceId: string, stored: PresenceActivity | undefined): boolean {
    const live = useSyncExternalStore(subscribeDeviceActivities, () => readDeviceActivity(deviceId));
    return latestActivity(stored, live)?.connected ?? false;
}
