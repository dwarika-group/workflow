import { loadActivitySnapshots } from 'modules/attendance/activity/activity.cache';
import { employeePresence } from 'util/activity.util';

export const withLatestEmployeeActivity = async <
    T extends { id: string; locked_at?: string | null; pin_updated_at?: string | null },
>(
    employees: T[],
) => {
    const snapshots = await loadActivitySnapshots(employees.map(({ id }) => id));
    const now = Date.now();
    return employees.map(({ pin_updated_at, ...employee }) => {
        const { activityAt, createdAt } = snapshots.get(employee.id) ?? {};
        return {
            ...employee,
            ...(employee.locked_at === undefined && pin_updated_at !== undefined ? { locked_at: pin_updated_at } : {}),
            ...employeePresence(
                activityAt === undefined ? [] : [{ created_at: new Date(activityAt) }],
                now,
                createdAt === undefined ? undefined : new Date(createdAt),
            ),
        };
    });
};
