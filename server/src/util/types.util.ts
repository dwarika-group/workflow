import type { EmployeeActivity } from './activity.util';
import type { PinMetadata } from './pin.util';

export const MODULES = [
    'CHECKLISTS',
    'CHAINLISTS',
    'PIPELINES',
    'EMPLOYEES',
    'BROADCASTS',
    'PERFORMANCE',
    'ATTENDANCE',
    'TIMETABLES',
    'STORAGE',
] as const;

export type ModuleName = (typeof MODULES)[number];

export { EmployeeSettingType as EMPLOYEE_SETTING_TYPE } from '@prisma/client';
export type { EmployeeSettingType } from '@prisma/client';

export const readSetting = (
    settings: readonly { name: string; status: boolean }[],
    name: string,
    fallback = false,
): boolean => settings.find((s) => s.name === name)?.status ?? fallback;

export const toPermission = (row: { name: string; status: 'READ' | 'WRITE'; amount: number | null }): Permission => ({
    module: row.name,
    status: row.status,
    ...(row.amount === null ? {} : { amount: row.amount }),
});

export interface AuthUser extends PinMetadata {
    id: string;
    activity: EmployeeActivity;
    name: string;
    phone: string;
    phone_code?: string;
    designation: string;
    avatar?: string;
    photo?: string;
    note: string;
    is_owner: boolean;
    deleted_at?: Date | null;
}

export interface Permission {
    module: string;
    status: 'READ' | 'WRITE';
    amount?: number;
}

export interface JwtPayload {
    /** The employee the token belongs to. */
    sub: string;
    aud?: string;
    /** The sign-in session, shared by its access and refresh tokens. */
    sid: string;
    tty: 'ACCESS' | 'REFRESH';
    iat?: number;
    exp?: number;
}

declare global {
    namespace Express {
        interface Request {
            user?: AuthUser;
            decoded?: JwtPayload;
            isWrite?: boolean;
            leaveAnyEmployee?: boolean;
        }
    }
}
