import { exactSearchField } from './checklistSearch';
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
    return [date, exactSearchField(month), exactSearchField(month.padStart(2, '0'))];
}
