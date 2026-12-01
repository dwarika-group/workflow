import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { singleFlight } from 'config/cache.config';
import { compact } from './response.util';
import type { AuthUser, Permission } from './types.util';
import { EMPLOYEE_SETTING_TYPE, readSetting } from './types.util';
import { cachePermissions, cacheUser, getCachedPermissions, getCachedUser } from './token.util';
import { employeePresence, LATEST_ACTIVITY_SELECT } from './activity.util';
import { shapePinMetadata } from './pin.util';

export const EMPLOYEE_SELECT = {
    id: true,
    name: true,
    avatar_url: true,
    department: true,
    designation: true,
};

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
    avatar_url: string | null;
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
            avatar_url: dbUser.avatar_url ?? undefined,
            note:
                typeof dbUser.note === 'string' ? dbUser.note : dbUser.note === null ? '' : JSON.stringify(dbUser.note),
            is_owner: readSetting(dbUser.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER),
            deleted_at: dbUser.deleted_at,
        }),
        ...employeePresence(dbUser.activities, undefined, dbUser.created_at),
        ...shapePinMetadata(dbUser),
    }) as AuthUser;

export const resolveUser = async (userId: string): Promise<AuthUser | null> => {
    const cached = await getCachedUser(userId);
    if (
        cached &&
        typeof cached.phone_code === 'string' &&
        !('pin_enabled' in cached) &&
        !('pin_updated_at' in cached) &&
        (cached.locked_at === undefined || typeof cached.locked_at === 'string')
    )
        return cached;

    const user = await singleFlight(`user:${userId}`, async () => {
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
                avatar_url: true,
                settings: { where: { name: EMPLOYEE_SETTING_TYPE.IS_OWNER }, select: { name: true, status: true } },
                note: true,
                deleted_at: true,
            },
        });
        if (!dbUser) return null;
        const shaped = buildUserShape(dbUser);
        await cacheUser(userId, shaped);
        return shaped;
    });
    return user;
};

export const resolvePermissions = async (userId: string): Promise<Permission[]> => {
    const cached = await getCachedPermissions(userId);
    if (cached) return cached;

    return singleFlight(`perms:${userId}`, async () => {
        const rows = await prisma.employeePermission.findMany({
            where: { employee_id: userId },
            select: { name: true, status: true },
        });
        const mapped = rows.map((r) => ({ module: r.name, status: r.status })) as Permission[];
        await cachePermissions(userId, mapped);
        return mapped;
    });
};
