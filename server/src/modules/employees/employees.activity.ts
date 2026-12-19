import { loadActivitySnapshots } from 'modules/attendance/activity/activity.cache';
import { employeePresence } from 'util/activity.util';

export const withLatestEmployeeActivity = async <T extends { id: string }>(employees: T[]) => {
    const snapshots = await loadActivitySnapshots(employees.map(({ id }) => id));
    const now = Date.now();
    return employees.map((employee) => {
        const { activityAt, createdAt, interactionAt } = snapshots.get(employee.id) ?? {};
        return {
            ...employee,
            ...employeePresence(
                activityAt === undefined ? [] : [{ created_at: new Date(activityAt) }],
                now,
                createdAt === undefined ? undefined : new Date(createdAt),
                interactionAt,
            ),
        };
    });
};
