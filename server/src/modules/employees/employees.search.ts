import { matchesSearch, searchKeywords } from 'util/search.util';
import { EMPLOYEE_SETTING_TYPE, readSetting } from 'util/types.util';
import type { ActivityStatus } from 'util/activity.util';
import type { SearchEmployeeRow } from './employees.model';

const PRESENCE_TERMS = new Set<string>(['ONLINE', 'IDLE', 'OFFLINE']);
const GENDER_TERMS = new Set(['male', 'female']);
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

export function parseEmployeeSearch(query: string) {
    const quoted: string[] = [];
    let remaining = query.toLowerCase().replace(/"[^"]*(?:"|$)/g, (phrase) => {
        quoted.push(phrase);
        return ' ';
    });
    const count = remaining.match(
        /\b(?:permission\s+count|permissions?)\s*[:=]?\s*(\d+)\b|\b(?:has\s+)?(\d+)\s+permissions?\b/,
    );
    if (count) remaining = remaining.replace(count[0], ' ');

    const time = remaining.match(/\b(\d{1,2}):(\d{2})(?:\s*(am|pm))?\b/);
    let startTime: number | undefined;
    if (time) {
        const hours = Number(time[1]);
        startTime = (time[3] ? (hours % 12) + (time[3] === 'pm' ? 12 : 0) : hours) * 60 + Number(time[2]);
        remaining = remaining.replace(time[0], ' ');
    }

    const enabledSettings = GENERAL_SETTINGS.filter(({ term }) => new RegExp(`\\b${term}\\b`).test(remaining));
    for (const { term } of enabledSettings) remaining = remaining.replace(term, ' ');

    const keywords = searchKeywords([remaining, ...quoted].join(' '));
    const presence = keywords
        .map((word) => word.toUpperCase())
        .filter((word): word is ActivityStatus => PRESENCE_TERMS.has(word));
    const staticTerms = keywords.filter((word) => !PRESENCE_TERMS.has(word.toUpperCase()));
    return {
        staticTerms,
        presence,
        permissionCount: count ? Number(count[1] ?? count[2]) : undefined,
        startTime,
        enabledSettings,
    };
}

export function matchesEmployeeSearch(
    employee: SearchEmployeeRow,
    {
        staticTerms,
        permissionCount,
        startTime,
        enabledSettings,
    }: Omit<ReturnType<typeof parseEmployeeSearch>, 'presence'>,
): boolean {
    if (permissionCount !== undefined && employee.permissions.length !== permissionCount) return false;
    if (enabledSettings.some(({ name, fallback }) => !readSetting(employee.settings, name, fallback))) return false;

    if (startTime !== undefined) {
        const [hours, minutes] = employee.start_time.split(':').map(Number);
        if ((hours ?? 0) * 60 + (minutes ?? 0) !== startTime) return false;
    }

    const birthDate = employee.birth_date?.toISOString().slice(0, 10);
    const fields = [
        employee.name,
        employee.designation,
        employee.department,
        employee.phone,
        `${employee.phone_code}${employee.phone}`,
        employee.email,
        employee.gender,
        employee.blood_group,
        employee.blood_group?.replace('_POS', '+').replace('_NEG', '-'),
        employee.qualification,
        birthDate,
        birthDate?.split('-').reverse().join('/'),
        employee.birth_date && BIRTH_DATE_FORMAT.format(employee.birth_date),
        employee.marital_status,
        employee.nationality,
        employee.nationality?.replaceAll('_', ' '),
        employee.religion,
        employee.religion?.replaceAll('_', ' '),
        employee.religion === 'NONE' ? 'Unaffiliated' : null,
        employee.religion === 'BAHAI' ? "Baha'i" : null,
        employee.religion === 'SPIRITUAL_NOT_RELIGIOUS' ? 'Spiritual but not Religious' : null,
        employee.start_time,
        `working hours ${employee.working_hours} ${employee.working_hours === 1 ? 'hour' : 'hours'}`,
        employee.break_duration ? `break duration ${employee.break_duration} minutes` : 'break duration 0 minutes none',
        ...employee.permissions.map(({ name, status }) => `${name} ${status}`),
    ];
    return staticTerms.every((word) =>
        GENDER_TERMS.has(word) ? employee.gender.toLowerCase() === word : matchesSearch([word], fields),
    );
}
