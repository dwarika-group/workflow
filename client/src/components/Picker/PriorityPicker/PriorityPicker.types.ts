import type { SxProps, Theme } from '@mui/material';
import type { PRIORITY_OPTIONS } from './PriorityPicker.model';

export type Priority = (typeof PRIORITY_OPTIONS)[number]['value'];

export interface PriorityPickerProps {
    value: Priority;
    onChange: (value: Priority) => void;
    label?: string;
    required?: boolean;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    sx?: SxProps<Theme>;
}
