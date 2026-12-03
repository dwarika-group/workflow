import type { ReactNode } from 'react';
import type { SxProps, Theme } from '@mui/material';

export interface OptionPickerProps<T extends string | number = string> {
    options: readonly { label: string; value: T }[];
    value: T | null;
    onChange: (value: T) => void;
    label: string;
    placeholder?: string;
    shrinkLabel?: boolean;
    required?: boolean;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    sx?: SxProps<Theme>;
    renderOption?: (option: { label: string; value: T }) => ReactNode;
    groupBy?: (option: { label: string; value: T }) => string;
    getOptionDisabled?: (option: { label: string; value: T }) => boolean;
}
