export const PRIORITY_OPTIONS = [
    { value: 'HIGH', label: 'High' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'LOW', label: 'Low' },
] as const;

export const PRIORITY_LABEL: Record<string, string> = Object.fromEntries(
    PRIORITY_OPTIONS.map((o) => [o.value, o.label]),
);
