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
