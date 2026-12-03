export const FREQUENCY_OPTIONS = [
    { value: 'DAILY', label: 'Daily' },
    { value: 'WEEKLY', label: 'Weekly' },
    { value: 'FORTNIGHTLY', label: 'Fortnightly' },
    { value: 'MONTHLY', label: 'Monthly' },
    { value: 'QUARTERLY', label: 'Quarterly' },
    { value: 'SEMIANNUALLY', label: 'Semiannually' },
    { value: 'ANNUALLY', label: 'Annually' },
] as const;

export const ONCE_DISPLAY = [{ value: 'ONCE', label: 'Once' }] as const;

export const FREQUENCY_LABEL: Record<string, string> = Object.fromEntries(
    FREQUENCY_OPTIONS.map((o) => [o.value, o.label]),
);
