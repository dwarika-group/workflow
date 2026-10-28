import { useMemo } from 'react';
import dayjs from 'utils/dayjs';
import { YEAR_PICKER_START_YEAR, getYearOptions } from './YearPicker.model';

export function useYearPickerViewModel() {
    const options = useMemo(() => getYearOptions(YEAR_PICKER_START_YEAR, dayjs().year()), []);
    return { options };
}
