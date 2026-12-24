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
    {
        id: 'STORAGE',
        label: 'Storage',
        description: 'Upload, share and download files with your team',
    },
] as const satisfies readonly {
    id: string;
    label: string;
    description: string;
}[];

export function mapPermissions(
    raw: Array<{ module: string; status: 'READ' | 'WRITE'; amount?: number }>,
): Permission[] {
    return raw.map((p) => ({
        module: p.module as Permission['module'],
        type: p.status,
        ...(p.amount === undefined ? {} : { amount: p.amount }),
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

export interface ModuleMode {
    type: Permission['type'];
    isTemp: boolean;
    canWrite: boolean;
    writeLocked: boolean;
}

export function resolveModuleMode(
    permissions: Permission[] | undefined,
    pendingPermissions: Permission[] | null,
    module: Permission['module'],
): ModuleMode {
    const committedWrite = hasModuleAccess(permissions, module, 'WRITE');
    const canWrite = pendingPermissions ? hasModuleAccess(pendingPermissions, module, 'WRITE') : committedWrite;
    const isTemp = canWrite !== committedWrite;
    return { type: canWrite ? 'WRITE' : 'READ', isTemp, canWrite, writeLocked: isTemp && canWrite };
}

export function lockWriteActions<T extends { id: string; disabled?: boolean }>(
    items: T[],
    locked: boolean,
    readActionIds: readonly string[] = [],
): T[] {
    if (!locked) return items;
    return items.map((item) => (readActionIds.includes(item.id) ? item : { ...item, disabled: true }));
}
