import { findLatestEmployeeActivities } from 'modules/attendance/activity/activity.model';
import { employeePresence } from 'util/activity.util';

export const latestEmployeeActivities = async (ids?: string[]) => {
    if (ids?.length === 0) return [];
    const rows = await findLatestEmployeeActivities(ids);
    const now = Date.now();
    return rows.map(({ id, created_at, activities }) => ({ id, ...employeePresence(activities, now, created_at) }));
};

export const withLatestEmployeeActivity = async <T extends { id: string }>(employees: T[]) => {
    const latest = new Map((await latestEmployeeActivities(employees.map((e) => e.id))).map((e) => [e.id, e]));
    return employees.map((employee) => ({ ...employee, ...(latest.get(employee.id) ?? employeePresence([])) }));
};
