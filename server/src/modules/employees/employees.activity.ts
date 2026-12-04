import { loadActivitySnapshots } from 'modules/attendance/activity/activity.cache';
import { employeePresence } from 'util/activity.util';

export const withLatestEmployeeActivity = async <
    T extends { id: string; locked_at?: string | null; pin_updated_at?: string | null; pin_enabled?: boolean },
>(
    employees: T[],
) => {
    const snapshots = await loadActivitySnapshots(employees.map(({ id }) => id));
    const now = Date.now();
    return employees.map(({ pin_enabled, pin_updated_at, locked_at, ...employee }) => {
        const { activityAt, createdAt, interactionAt } = snapshots.get(employee.id) ?? {};
        const pinTimestamp = locked_at ?? pin_updated_at;
        return {
            ...employee,
            ...(pin_enabled !== false && pinTimestamp ? { locked_at: pinTimestamp } : {}),
            ...employeePresence(
                activityAt === undefined ? [] : [{ created_at: new Date(activityAt) }],
                now,
                createdAt === undefined ? undefined : new Date(createdAt),
                interactionAt,
            ),
        };
    });
};
