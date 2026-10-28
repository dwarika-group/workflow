import type { SxProps, Theme } from '@mui/material';
import type { FREQUENCY_OPTIONS, ONCE_DISPLAY } from './FrequencyPicker.model';

export type Frequency = (typeof FREQUENCY_OPTIONS)[number]['value'];

export type FrequencyDisplayValue = Frequency | (typeof ONCE_DISPLAY)[number]['value'];

export interface FrequencyPickerProps {
    value: Frequency | null;
    onChange: (value: Frequency) => void;
    label?: string;
    required?: boolean;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    sx?: SxProps<Theme>;
}
