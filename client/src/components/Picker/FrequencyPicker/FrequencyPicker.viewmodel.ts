import { FREQUENCY_OPTIONS, ONCE_DISPLAY } from './FrequencyPicker.model';
import type { FrequencyDisplayValue, FrequencyPickerProps } from './FrequencyPicker.types';

export function useFrequencyPickerViewModel({
    value,
    onChange,
    disabled,
}: Pick<FrequencyPickerProps, 'value' | 'onChange' | 'disabled'>) {
    const showsOnce = !!disabled && value === null;

    const handleChange = (next: FrequencyDisplayValue) => {
        if (next !== ONCE_DISPLAY[0].value) onChange(next);
    };

    return {
        options: showsOnce ? ONCE_DISPLAY : FREQUENCY_OPTIONS,
        selected: showsOnce ? ONCE_DISPLAY[0].value : value,
        handleChange,
    };
}
