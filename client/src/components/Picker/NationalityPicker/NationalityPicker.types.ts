import type { SxProps, Theme } from '@mui/material';
import type { NATIONALITIES } from './NationalityPicker.model';

export type Nationality = keyof typeof NATIONALITIES;

export interface NationalityPickerProps {
    value: Nationality | '';
    onChange: (value: Nationality | '') => void;
    label?: string;
    required?: boolean;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
    fullWidth?: boolean;
    sx?: SxProps<Theme>;
}
