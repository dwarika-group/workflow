import { formatDuration } from './duration';
import { exactSearchField } from './checklistSearch';
const clockFormatters = new Map<string, Intl.DateTimeFormat>();
const monthNumberFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

export function chainlistDateTokens(value: string | Date | null | undefined, timeZone: string): string {
    if (!value) return '';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    const existing = dateFormatters.get(timeZone);
    const format =
        existing ??
        new Intl.DateTimeFormat('en-US', {
            timeZone,
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
        });
    if (!existing) dateFormatters.set(timeZone, format);
    return format
        .formatToParts(date)
        .filter(({ type }) => type !== 'literal')
        .map(({ value }) => value)
        .join(' ');
}

export function chainlistDateSearchFields(value: string | Date | null | undefined, timeZone: string) {
    const date = chainlistDateTokens(value, timeZone);
    if (!date || !value) return [];
    const formatter =
        monthNumberFormatters.get(timeZone) ?? new Intl.DateTimeFormat('en-US', { timeZone, month: 'numeric' });
    monthNumberFormatters.set(timeZone, formatter);
    const month = formatter.format(new Date(value));
    const [weekday, monthName, day, year] = date.split(' ');
    if (!weekday || !monthName || !day || !year) return [];
    const numericDate = `${day.padStart(2, '0')}/${month.padStart(2, '0')}`;
    return [
        date,
        exactSearchField(day.padStart(2, '0')),
        exactSearchField(month),
        exactSearchField(month.padStart(2, '0')),
        `${weekday.slice(0, 3)} ${monthName.slice(0, 3)} ${day}, ${year}`,
        exactSearchField(numericDate),
        exactSearchField(`${numericDate}/${year}`),
        exactSearchField(`${year}-${numericDate.split('/').reverse().join('-')}`),
    ];
}

export function chainlistTimestampSearchFields(value: string | Date | null | undefined, timeZone: string) {
    const dateFields = chainlistDateSearchFields(value, timeZone);
    if (!value || !dateFields.length) return dateFields;
    const formatter =
        clockFormatters.get(timeZone) ??
        new Intl.DateTimeFormat('en-GB', {
            timeZone,
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        });
    clockFormatters.set(timeZone, formatter);
    const parts = formatter.formatToParts(new Date(value));
    const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
    const clock = `${part('hour')}:${part('minute')}`;
    return [...dateFields, exactSearchField(clock), exactSearchField(`${part('day')}/${part('month')} ${clock}`)];
}

export const serialSearchFields = (serial: number) => [serial, exactSearchField(`#${serial}`)];

export const formResponseSearchFields = (
    fields: readonly ({ label?: string; type?: string; data?: unknown } | null)[] | null | undefined,
) =>
    (fields ?? []).flatMap((field) => {
        if (!field) return [];
        const { label, type, data } = field;
        if (type === 'photos' || type === 'documents') return [];
        const duration = type === 'duration' && typeof data === 'string' && data ? Number(data) : NaN;
        return [label, data, Number.isFinite(duration) ? formatDuration(duration) : undefined];
    });

export const formLinkLabelSearchFields = (links: unknown) =>
    Array.isArray(links) ? links.flatMap((link) => (typeof link?.label === 'string' ? [link.label] : [])) : [];

export function stepSummarySearchFields(step: {
    name: string;
    position: number;
    type: string;
    duration: number;
    setting_async_mode: boolean;
    setting_utility_mode: boolean;
    doer_ids: readonly string[];
}) {
    const timing =
        step.type === 'LINK'
            ? step.setting_async_mode
                ? 'Async'
                : 'Sync'
            : step.setting_utility_mode
              ? 'Async'
              : formatDuration(step.duration);
    const assignees = step.type === 'LINK' ? 'System' : step.doer_ids.length ? undefined : 'Unassigned';
    const others = step.doer_ids.length > 1 ? `+ ${step.doer_ids.length - 1} others` : undefined;
    return [step.name, `Step ${step.position + 1}`, step.position + 1, timing, assignees, others];
}

export const workspaceSearchFields = (
    task: {
        serial_number: number;
        form_data: Parameters<typeof formResponseSearchFields>[0];
        step_name: string;
        project_name: string;
        blueprint_name: string;
        planned_at: string | Date | null;
        completed_at?: string | Date | null;
        row_created_at: string | Date;
        remarks: string | null;
        duration: number;
        chooseDoer?: boolean;
    },
    timeZone: string,
    resolutions: string[],
    people: readonly (string | null | undefined)[],
) => [
    ...serialSearchFields(task.serial_number),
    ...formResponseSearchFields(task.form_data),
    task.step_name,
    task.project_name,
    task.blueprint_name,
    ...chainlistTimestampSearchFields(task.planned_at, timeZone),
    ...chainlistTimestampSearchFields(task.completed_at, timeZone),
    ...chainlistTimestampSearchFields(task.row_created_at, timeZone),
    task.remarks,
    formatDuration(task.duration),
    task.chooseDoer ? 'Doer' : undefined,
    task.completed_at ? ['Yes', 'Completed'] : resolutions,
    people,
];
