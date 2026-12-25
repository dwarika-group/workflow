import type { Employee } from './EmployeeProvider.types';
import { latestActivity } from 'utils/presence';
import type { Presence, PresenceActivity } from 'utils/presence';

export type EmployeePresence = Presence;
export type EmployeeActivity = PresenceActivity;

export function preserveEmployeeActivities(previous: Employee[], incoming: Employee[]): Employee[] {
    if (previous === incoming || previous.length === 0) return incoming;
    const byId = new Map(previous.map((employee) => [employee.id, employee]));
    return incoming.map((employee) => {
        const activity = latestActivity(byId.get(employee.id)?.activity, employee.activity);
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
        const activity = latestActivity(employee.activity, update.activity);
        if (activity === employee.activity) return employee;
        changed = true;
        return { ...employee, activity };
    });
    return changed ? next : employees;
}
