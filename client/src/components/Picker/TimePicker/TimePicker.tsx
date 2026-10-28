import { OptionPicker } from 'components/Picker/OptionPicker';
import { useTimePickerViewModel } from './TimePicker.viewmodel';
import type { TimePickerProps } from './TimePicker.types';

export function TimePicker({ options, date, value, onChange, disabled, label = 'Time', ...rest }: TimePickerProps) {
    const { availableOptions } = useTimePickerViewModel({ options, date, value, onChange, disabled });

    return (
        <OptionPicker
            options={availableOptions}
            value={value}
            onChange={onChange}
            disabled={disabled}
            label={label}
            {...rest}
        />
    );
}
