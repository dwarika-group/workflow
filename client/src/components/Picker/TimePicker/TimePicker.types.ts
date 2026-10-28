import type { SxProps, Theme } from '@mui/material';
import type { Dayjs } from 'dayjs';

export interface TimePickerProps {
    options: readonly { label: string; value: string }[];
    date: Dayjs | null;
    value: string | null;
    onChange: (value: string | null) => void;
    label?: string;
    required?: boolean;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    sx?: SxProps<Theme>;
}
