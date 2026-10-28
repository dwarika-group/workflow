import { OptionPicker } from 'components/Picker/OptionPicker';
import { useYearPickerViewModel } from './YearPicker.viewmodel';
import type { YearPickerProps } from './YearPicker.types';

export function YearPicker({ label = 'Year', ...rest }: YearPickerProps) {
    const { options } = useYearPickerViewModel();

    return <OptionPicker options={options} label={label} {...rest} />;
}
