import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { compact } from './response.util';
import type { AuthUser, Permission } from './types.util';
import { EMPLOYEE_SETTING_TYPE, readSetting, toPermission } from './types.util';
import { readCachedPermissions, readCachedUser } from './token.util';
import { employeePresence, LATEST_ACTIVITY_SELECT } from './activity.util';
import { isEmployeeConnected } from 'core/socket';
import { shapePinMetadata } from './pin.util';
import { PHOTO_RECORD_SELECT, imageNames } from 'modules/employees/employees.record';

interface DbUser {
    created_at?: Date;
    id: string;
    pin_hash?: string | null;
    locked_at?: Date | null;
    activities?: { created_at: Date }[];
    name: string;
    phone: string;
    phone_code?: string;
    designation: string;
    records: { name: string | null; data: string | null; type: 'PHOTO' | 'DOCUMENT' }[];
    settings: { name: string; status: boolean }[];
    note: Prisma.JsonValue;
    deleted_at: Date | null;
}

export const buildUserShape = (dbUser: DbUser): AuthUser =>
    ({
        ...compact({
            id: dbUser.id,
            name: dbUser.name,
            phone: dbUser.phone,
            phone_code: dbUser.phone_code,
            designation: dbUser.designation,
            ...imageNames(dbUser.records),
            note: dbUser.note === null ? '' : JSON.stringify(dbUser.note),
            is_owner: readSetting(dbUser.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER),
            deleted_at: dbUser.deleted_at,
        }),
        ...employeePresence(dbUser.activities, isEmployeeConnected(dbUser.id)),
        ...shapePinMetadata(dbUser),
    }) as AuthUser;

export const resolveUser = (userId: string): Promise<AuthUser | null> =>
    readCachedUser(userId, async () => {
        const dbUser = await prisma.employee.findUnique({
            where: { id: userId },
            select: {
                id: true,
                ...LATEST_ACTIVITY_SELECT,
                pin_hash: true,
                locked_at: true,
                name: true,
                phone: true,
                phone_code: true,
                designation: true,
                records: PHOTO_RECORD_SELECT,
                settings: { where: { name: EMPLOYEE_SETTING_TYPE.IS_OWNER }, select: { name: true, status: true } },
                note: true,
                deleted_at: true,
            },
        });
        return dbUser ? buildUserShape(dbUser) : null;
    });

export const resolvePermissions = (userId: string): Promise<Permission[]> =>
    readCachedPermissions(userId, async () => {
        const rows = await prisma.employeePermission.findMany({
            where: { employee_id: userId },
            select: { name: true, status: true, amount: true },
        });
        return rows.map(toPermission);
    });
