import { exactSearchField, matchesSearchFields } from 'util/searchMatch';
import { chainlistDateSearchFields } from 'util/chainlistSearch';
import { EMPLOYEE_SETTING_TYPE, readSetting } from 'util/types.util';
import type { ActivityStatus } from 'util/activity.util';
import type { SearchEmployeeRow } from './employees.model';

const PRESENCE_STATUSES = ['ONLINE', 'IDLE', 'OFFLINE'] as const;
const BIRTH_DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});

const GENERAL_SETTINGS = [
    { term: 'system owner', name: EMPLOYEE_SETTING_TYPE.IS_OWNER, fallback: false },
    { term: 'generate attendance', name: EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE, fallback: false },
    { term: 'birthday wish', name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH, fallback: true },
    { term: 'task reminders', name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, fallback: true },
] as const;

export const searchesEmployeePresence = (terms: readonly string[]) => matchesSearchFields(terms, PRESENCE_STATUSES);

export const matchesEmployeePresence = (terms: readonly string[], status: ActivityStatus) =>
    matchesSearchFields(terms, [status]);

export function matchesEmployeeSearch(employee: SearchEmployeeRow, terms: readonly string[]): boolean {
    const [hours, minutes] = employee.start_time.split(':');
    const hour = Number(hours);
    const permissions = employee.permissions.length;
    const birthDate = employee.birth_date?.toISOString().slice(0, 10);
    const fields = [
        employee.name,
        employee.designation,
        employee.department,
        employee.phone,
        `${employee.phone_code}${employee.phone}`,
        employee.email,
        exactSearchField(employee.gender),
        employee.blood_group,
        employee.blood_group?.replace('_POS', '+').replace('_NEG', '-'),
        employee.qualification,
        birthDate,
        birthDate?.split('-').reverse().join('/'),
        employee.birth_date && BIRTH_DATE_FORMAT.format(employee.birth_date),
        ...chainlistDateSearchFields(employee.birth_date, 'UTC'),
        employee.created_at.getUTCFullYear(),
        employee.marital_status,
        employee.nationality,
        employee.nationality?.replaceAll('_', ' '),
        employee.religion,
        employee.religion?.replaceAll('_', ' '),
        employee.religion === 'NONE' ? 'Unaffiliated' : null,
        employee.religion === 'BAHAI' ? "Baha'i" : null,
        employee.religion === 'SPIRITUAL_NOT_RELIGIOUS' ? 'Spiritual but not Religious' : null,
        employee.start_time,
        `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'am' : 'pm'}`,
        `${permissions} ${permissions === 1 ? 'permission' : 'permissions'}`,
        `permission count: ${permissions}`,
        `permission count ${permissions}`,
        GENERAL_SETTINGS.filter(({ name, fallback }) => readSetting(employee.settings, name, fallback)).map(
            ({ term }) => term,
        ),
        `working hours ${employee.working_hours} ${employee.working_hours === 1 ? 'hour' : 'hours'}`,
        employee.break_duration ? `break duration ${employee.break_duration} minutes` : 'break duration 0 minutes none',
        ...employee.permissions.map(({ name, status }) => `${name} ${status}`),
    ];
    return matchesSearchFields(terms, fields);
}
