export const LATEST_ACTIVITY_SELECT = {
    created_at: true,
    activities: {
        where: { is_lock_undo: false },
        orderBy: { created_at: 'desc' as const },
        take: 1,
        select: { created_at: true },
    },
};

export const ONLINE_WINDOW_MS = 5 * 60_000;

export type ActivityStatus = 'ONLINE' | 'IDLE' | 'OFFLINE';

export interface PresenceActivity {
    status: ActivityStatus;
    active_at: number | null;
    connected: boolean;
    at: number;
}

export type EmployeeActivity = PresenceActivity;

export const getActivityStatus = (
    activeAt: number | undefined,
    connected: boolean,
    now = Date.now(),
): ActivityStatus =>
    activeAt !== undefined && now - activeAt <= ONLINE_WINDOW_MS ? 'ONLINE' : connected ? 'IDLE' : 'OFFLINE';

export const presenceActivity = (
    activeAt: number | undefined,
    connected: boolean,
    now = Date.now(),
): PresenceActivity => ({
    status: getActivityStatus(activeAt, connected, now),
    active_at: activeAt === undefined ? null : activeAt / 1000,
    connected,
    at: now / 1000,
});

export const employeePresence = (
    activities: { created_at: Date }[] | undefined,
    connected = false,
    now = Date.now(),
): { activity: EmployeeActivity } => ({
    activity: presenceActivity(activities?.[0]?.created_at.getTime(), connected, now),
});
