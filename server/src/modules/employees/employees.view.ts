import { compact } from 'util/response.util';
import type { DetailEmployeeRowWithDeleted } from './employees.model';
import type { ModuleName } from 'util/types.util';
import { EMPLOYEE_SETTING_TYPE, readSetting } from 'util/types.util';
import { employeePresence } from 'util/activity.util';
import { shapePinMetadata } from 'util/pin.util';
import { imageNames, documentRecords } from './employees.record';

interface PermissionRow {
    name: ModuleName;
    status: string;
}

type SettingRow = { name: string; status: boolean }[];

export const shapeEmployee = (e: DetailEmployeeRowWithDeleted) => {
    const {
        id,
        settings,
        deleted_at,
        permissions,
        records,
        members,
        addresses,
        accounts,
        birth_date,
        activities,
        created_at,
        pin_hash,
        locked_at,
        ...optional
    } = e;
    return {
        id,
        ...employeePresence(activities, undefined, created_at),
        ...shapePinMetadata({ pin_hash, locked_at }),
        is_owner: readSetting(settings, EMPLOYEE_SETTING_TYPE.IS_OWNER),
        setting_birthday_wish: readSetting(settings, EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH, true),
        setting_generate_attendance: readSetting(settings, EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE),
        setting_task_reminders: readSetting(settings, EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, true),
        is_deleted: deleted_at != null,
        ...compact({ ...optional, ...imageNames(records) }),
        birth_date,
        records: documentRecords(records),
        members,
        addresses,
        accounts,
        permissions: (permissions ?? []).map((p) => ({
            module: p.name,
            status: p.status,
        })),
    };
};

export const shapeListEmployee = <
    T extends {
        id: string;
        settings: SettingRow;
        deleted_at: Date | null;
        permissions?: PermissionRow[] | null;
        created_at?: Date;
        activities?: { created_at: Date }[];
        pin_hash?: string | null;
        locked_at?: Date | null;
        records?: { name: string | null; data: string | null; type: 'PHOTO' | 'DOCUMENT' }[];
    },
>({
    id,
    settings,
    deleted_at,
    permissions,
    activities,
    pin_hash,
    locked_at,
    records,
    ...rest
}: T) => ({
    id,
    ...employeePresence(activities, undefined, rest.created_at),
    ...shapePinMetadata({ pin_hash, locked_at }),
    is_owner: readSetting(settings, EMPLOYEE_SETTING_TYPE.IS_OWNER),
    is_deleted: deleted_at != null,
    ...compact({ ...rest, ...(records ? imageNames(records) : {}) }),
    permissions: (permissions ?? []).map((p) => ({
        module: p.name,
        status: p.status,
    })),
});

interface SocketEmployeeInput {
    created_at?: Date;
    id: string;
    pin_hash?: string | null;
    locked_at?: Date | null;
    activities?: { created_at: Date }[];
    settings: SettingRow;
    deleted_at?: Date | null;
    name?: string;
    phone_code?: string;
    phone?: string;
    gender?: string;
    blood_group?: string | null;
    designation?: string;
    department?: string;
    start_time?: string;
    working_hours?: number;
    break_duration?: number;
    qualification?: string | null;
    email?: string | null;
    permissions?: PermissionRow[] | null;
}

export const withoutPrivateFields = <
    T extends { birth_date?: unknown; nationality?: unknown; religion?: unknown; marital_status?: unknown },
>({
    birth_date,
    nationality,
    religion,
    marital_status,
    ...employee
}: T): Omit<T, 'birth_date' | 'nationality' | 'religion' | 'marital_status'> => employee;

export const shapeSocketEmployee = (emp: SocketEmployeeInput) =>
    shapeListEmployee({
        id: emp.id,
        activities: emp.activities,
        created_at: emp.created_at,
        pin_hash: emp.pin_hash,
        locked_at: emp.locked_at,
        settings: emp.settings,
        deleted_at: emp.deleted_at ?? null,
        name: emp.name,
        phone_code: emp.phone_code,
        phone: emp.phone,
        gender: emp.gender,
        blood_group: emp.blood_group,
        designation: emp.designation,
        department: emp.department,
        qualification: emp.qualification,
        start_time: emp.start_time,
        working_hours: emp.working_hours,
        break_duration: emp.break_duration,
        email: emp.email,
        permissions: emp.permissions ?? [],
    });

export const shapeSocketEmployeeWithImages = (emp: SocketEmployeeInput, images: ReturnType<typeof imageNames>) => ({
    ...shapeSocketEmployee(emp),
    ...images,
});
