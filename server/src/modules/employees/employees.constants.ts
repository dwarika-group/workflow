import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { LATEST_ACTIVITY_SELECT } from 'util/activity.util';
import { PHOTO_RECORD_SELECT } from './employees.record';

export const EMPLOYEES_LIST_KEY = (year?: number): string => `v1:employees:list:${year ?? 'throughout'}`;
export const EMPLOYEES_LIST_PATTERN = 'v1:employees:list:*';
export const EMPLOYEE_ITEM_KEY = (id: string): string => `v1:employees:item:${id}`;
export const BIRTHDAY_WISHED_KEY = (employeeId: string, dateKey: string): string =>
    `v1:employees:birthday:wished:${employeeId}:${dateKey}`;
export const BIRTHDAY_ASSIGNMENTS_KEY = (dateKey: string): string => `v1:employees:birthday:assignments:${dateKey}`;
export const BIRTHDAY_GREETINGS_KEY = (dateKey: string): string => `v1:employees:birthday:greetings:${dateKey}`;
export const EMPLOYEE_SCHEDULE_KEY = (id: string): string => `v1:employees:item:schedule:${id}`;
export const EMPLOYEE_DETAIL_KEY = (id: string): string => `v1:employees:item:detail:${id}`;
export { REDIS_TTL, PAGE_SIZE };

const BASIC_SELECT = {
    ...LATEST_ACTIVITY_SELECT,
    pin_hash: true,
    locked_at: true,
    id: true,
    settings: { where: { name: EMPLOYEE_SETTING_TYPE.IS_OWNER }, select: { name: true, status: true } },
    deleted_at: true,
    records: PHOTO_RECORD_SELECT,
    name: true,
    phone_code: true,
    phone: true,
    gender: true,
    designation: true,
    department: true,
    start_time: true,
    working_hours: true,
    break_duration: true,
    qualification: true,
    blood_group: true,
    email: true,
};

export const LIST_SELECT = {
    ...BASIC_SELECT,
    permissions: { select: { name: true, status: true } },
};

export const REGISTRY_SELECT = {
    ...LIST_SELECT,
    birth_date: true,
    nationality: true,
    religion: true,
    marital_status: true,
};

export const DETAIL_SELECT = {
    ...BASIC_SELECT,
    birth_date: true,
    nationality: true,
    religion: true,
    marital_status: true,
    records: {
        orderBy: [{ created_at: 'desc' as const }, { id: 'asc' as const }],
        select: { id: true, name: true, number: true, data: true, type: true },
    },
    members: {
        select: {
            type: true,
            name: true,
            phone_code: true,
            phone: true,
            email: true,
            gender: true,
            blood_group: true,
            qualification: true,
            nationality: true,
            religion: true,
            birth_date: true,
            anniversary_date: true,
        },
    },
    addresses: { select: { type: true, address: true } },
    accounts: {
        select: {
            account_type: true,
            account_name: true,
            bank_name: true,
            account_no: true,
            ifsc_no: true,
            branch_name: true,
            branch_city: true,
        },
    },
    settings: { select: { name: true, status: true } },
    permissions: { select: { name: true, status: true } },
};

export const EMPLOYEES_SEARCH_KEY = (terms: readonly string[] | null, status: string, order: string): string =>
    `v1:employees:search:${status}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const EMPLOYEES_SEARCH_PATTERN = 'v1:employees:search:*';

export const SEARCH_LIST_SELECT = {
    ...LIST_SELECT,
    settings: { select: { name: true, status: true } },
    birth_date: true,
    marital_status: true,
    religion: true,
    nationality: true,
};
