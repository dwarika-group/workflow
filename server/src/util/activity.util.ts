export const LATEST_ACTIVITY_SELECT = {
    created_at: true,
    activities: {
        where: { is_lock_undo: false },
        orderBy: { created_at: 'desc' as const },
        take: 1,
        select: { created_at: true },
    },
};

export const activityTimestamp = (activities: { created_at: Date }[] | undefined): string | null =>
    activities?.[0]?.created_at.toISOString() ?? null;

export type ActivityStatus = 'ONLINE' | 'IDLE' | 'OFFLINE';

export interface EmployeeActivity {
    status: ActivityStatus;
    expires_at: number | null;
    offline_at?: number;
}

export const getActivityStatus = (lastActivityAt: string | null, now = Date.now()): ActivityStatus => {
    if (!lastActivityAt) return 'OFFLINE';
    const age = now - Date.parse(lastActivityAt);
    if (!Number.isFinite(age)) return 'OFFLINE';
    if (age <= 5 * 60_000) return 'ONLINE';
    if (age <= 15 * 60_000) return 'IDLE';
    return 'OFFLINE';
};

export const employeePresence = (
    activities: { created_at: Date }[] | undefined,
    now = Date.now(),
    createdAt?: Date,
    interactionAt?: number,
) => {
    const lastActivityAt = activityTimestamp(activities);
    const apiStatus = getActivityStatus(lastActivityAt, now);
    const interactionExpiry = interactionAt === undefined ? null : interactionAt / 1000 + 900;
    const status =
        apiStatus === 'OFFLINE' && interactionExpiry !== null && now <= interactionExpiry * 1000 ? 'IDLE' : apiStatus;
    const expires_at =
        lastActivityAt === null
            ? createdAt
                ? createdAt.getTime() / 1000
                : null
            : Date.parse(lastActivityAt) / 1000 + (status === 'ONLINE' ? 300 : 900);
    const activity: EmployeeActivity =
        status === 'ONLINE'
            ? {
                  status,
                  expires_at,
                  ...(interactionExpiry !== null && expires_at !== null && interactionExpiry > expires_at + 600
                      ? { offline_at: interactionExpiry }
                      : {}),
              }
            : {
                  status,
                  expires_at: interactionExpiry === null ? expires_at : Math.max(expires_at ?? 0, interactionExpiry),
              };
    return { activity };
};
