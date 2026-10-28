import { OptionPicker } from 'components/Picker/OptionPicker';
import { useFrequencyPickerViewModel } from './FrequencyPicker.viewmodel';
import type { FrequencyPickerProps } from './FrequencyPicker.types';

export function FrequencyPicker({
    value,
    onChange,
    label = 'Frequency',
    required,
    error,
    helperText,
    disabled,
    fullWidth,
    sx,
}: FrequencyPickerProps) {
    const { options, selected, handleChange } = useFrequencyPickerViewModel({ value, onChange, disabled });

    return (
        <OptionPicker
            options={options}
            value={selected}
            onChange={handleChange}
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
