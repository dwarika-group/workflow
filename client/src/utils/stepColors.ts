import { STEP_COLOR_LABEL, STEP_COLOR_VALUES } from '@shared/step-colors';

export interface StepColorOption {
    value: string;
    label: string;
}

export const STEP_COLOR_OPTIONS: StepColorOption[] = STEP_COLOR_VALUES.map((hex, i) => ({
    value: hex,
    label: STEP_COLOR_LABEL(i),
}));

export const STEP_COLOR_DEFAULT_VALUE = '';

export const STEP_COLOR_PICKER_OPTIONS: StepColorOption[] = [
    { value: STEP_COLOR_DEFAULT_VALUE, label: 'Default' },
    ...STEP_COLOR_OPTIONS,
];

export const stepColorLabel = (color: string | null | undefined): string | undefined =>
    color ? STEP_COLOR_OPTIONS.find(({ value }) => value.toLowerCase() === color.toLowerCase())?.label : undefined;

export const toPickerColor = (color: string | null): string => color ?? STEP_COLOR_DEFAULT_VALUE;
export const fromPickerColor = (value: string): string | null => (value === STEP_COLOR_DEFAULT_VALUE ? null : value);
