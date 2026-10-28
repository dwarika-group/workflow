import { OptionPicker } from 'components/Picker/OptionPicker';
import { NATIONALITY_OPTIONS } from './NationalityPicker.model';
import type { NationalityPickerProps } from './NationalityPicker.types';

export function NationalityPicker({
    value,
    onChange,
    label = 'Nationality',
    required,
    error,
    helperText,
    disabled,
    fullWidth,
    sx,
}: NationalityPickerProps) {
    return (
        <OptionPicker
            options={NATIONALITY_OPTIONS}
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
