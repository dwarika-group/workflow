import type { Permission } from './AuthProvider.types';

export const PERMISSIONS = [
    {
        id: 'CHECKLISTS',
        label: 'Checklists',
        description: 'Create and manage checklist tasks for employees',
    },
    {
        id: 'CHAINLISTS',
        label: 'Chainlists',
        description: 'View and resolve ongoing chainlist task timelines',
    },
    {
        id: 'PIPELINES',
        label: 'Pipelines',
        description: 'Manage blueprint templates and active projects',
    },
    {
        id: 'PERFORMANCE',
        label: 'Performance',
        description: 'View employee performance reports and reviews',
    },
    {
        id: 'ATTENDANCE',
        label: 'Attendance',
        description: 'View employee attendance and presence reports',
    },
    {
        id: 'EMPLOYEES',
        label: 'Employees',
        description: 'Manage employee profiles and personal records',
    },
    {
        id: 'BROADCASTS',
        label: 'Broadcasts',
        description: 'Send announcements and updates to employees',
    },
    {
        id: 'TIMETABLES',
        label: 'Timetables',
        description: 'Manage employee timetables and leave reports',
    },
] as const satisfies readonly {
    id: string;
    label: string;
    description: string;
}[];

export function mapPermissions(raw: Array<{ module: string; status: 'READ' | 'WRITE' }>): Permission[] {
    return raw.map((p) => ({
        module: p.module as Permission['module'],
        type: p.status,
    }));
}

export function hasModuleAccess(
    permissions: Permission[] | undefined,
    module: Permission['module'] | undefined,
    type?: 'WRITE',
): boolean {
    if (module === undefined) return true;
    if (permissions === undefined) return true;
    return permissions.some((p) => p.module === module && (!type || p.type === type));
}
