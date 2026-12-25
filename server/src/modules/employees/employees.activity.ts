import { isEmployeeConnected } from 'core/socket';
import { loadActivitySnapshots } from 'modules/attendance/activity/activity.cache';
import { presenceActivity } from 'util/activity.util';

export const withLatestEmployeeActivity = async <T extends { id: string }>(employees: T[]) => {
    const snapshots = await loadActivitySnapshots(employees.map(({ id }) => id));
    const now = Date.now();
    return employees.map((employee) => ({
        ...employee,
        activity: presenceActivity(snapshots.get(employee.id)?.activityAt, isEmployeeConnected(employee.id), now),
    }));
};
