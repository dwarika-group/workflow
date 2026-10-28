import { OptionPicker } from 'components/Picker/OptionPicker';
import { PRIORITY_OPTIONS } from './PriorityPicker.model';
import type { PriorityPickerProps } from './PriorityPicker.types';

export function PriorityPicker({
    value,
    onChange,
    label = 'Priority',
    required,
    error,
    helperText,
    disabled,
    fullWidth,
    sx,
}: PriorityPickerProps) {
    return (
        <OptionPicker
            options={PRIORITY_OPTIONS}
            value={value}
            onChange={onChange}
            label={label}
            required={required}
            error={error}
            helperText={helperText}
            disabled={disabled}
            fullWidth={fullWidth}
            sx={sx}
        />
    );
}
