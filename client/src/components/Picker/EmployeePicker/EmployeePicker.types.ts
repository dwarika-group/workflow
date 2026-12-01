import type { SxProps, Theme } from '@mui/material';
import type { Employee } from 'providers/EmployeeProvider';

export type EmployeePickerFilterType = 'blacklist' | 'whitelist';
export type EmployeePickerFilterMode = 'disabled' | 'removed';
export type EmployeePickerDisplayMode = 'create' | 'modify' | 'preview';

interface EmployeePickerBaseProps {
    label?: string;
    required?: boolean;
    disabled?: boolean;
    displayMode?: EmployeePickerDisplayMode;
    error?: boolean;
    helperText?: string;
    options?: Employee[];
    filterIds?: string[];
    filterType?: EmployeePickerFilterType;
    filterMode?: EmployeePickerFilterMode;
    names?: string[];
    sx?: SxProps<Theme>;
}

export interface EmployeePickerMultipleProps extends EmployeePickerBaseProps {
    pickerMode: 'multiple';
    value: Employee[];
    onChange: (value: Employee[]) => void;
    maxSelected?: number;
}

export interface EmployeePickerSingleProps extends EmployeePickerBaseProps {
    pickerMode: 'single';
    emptyValueLabel?: string;
    value: Employee | null;
    onChange: (value: Employee | null) => void;
}

export type EmployeePickerProps = EmployeePickerMultipleProps | EmployeePickerSingleProps;
