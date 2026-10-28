import type { SxProps, Theme } from '@mui/material';

export interface YearPickerProps {
    value: number | null;
    onChange: (value: number) => void;
    label?: string;
    required?: boolean;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    sx?: SxProps<Theme>;
}
