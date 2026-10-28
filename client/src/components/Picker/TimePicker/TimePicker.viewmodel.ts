import { useEffect, useState } from 'react';
import dayjs, { getAvailableTimeOptions } from 'utils/dayjs';
import { getDefaultTime } from './TimePicker.model';
import type { TimePickerProps } from './TimePicker.types';

export function useTimePickerViewModel({
    options,
    date,
    value,
    onChange,
    disabled,
}: Pick<TimePickerProps, 'options' | 'date' | 'value' | 'onChange' | 'disabled'>) {
    const [now, setNow] = useState(() => dayjs());

    useEffect(() => {
        if (disabled) return undefined;
        const timer = setInterval(() => setNow(dayjs()), 30_000);
        return () => clearInterval(timer);
    }, [disabled]);

    const availableOptions = disabled ? options : getAvailableTimeOptions(options, date, now);

    useEffect(() => {
        if (disabled) return;
        if (value && availableOptions.some((o) => o.value === value)) return;
        onChange(getDefaultTime(availableOptions));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date, now, disabled]);

    return { availableOptions };
}
