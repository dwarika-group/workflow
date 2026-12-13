import { FREQUENCY_LABEL as sharedLabels, type Frequency } from '@shared/repeat-day';

export const FREQUENCY_OPTIONS = Object.entries(sharedLabels).map(([value, label]) => ({
    value: value as Frequency,
    label,
}));

export const ONCE_DISPLAY = [{ value: 'ONCE', label: 'Once' }] as const;

export const FREQUENCY_LABEL: Record<string, string> = sharedLabels;
