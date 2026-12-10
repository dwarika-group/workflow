import { createContext, useContext, useState } from 'react';
import { Button, DialogActions } from '@mui/material';
import { usePickerContext, usePickerTranslations } from '@mui/x-date-pickers/hooks';
import type { PickersActionBarProps } from '@mui/x-date-pickers/PickersActionBar';
import { DatePicker } from 'components/Picker/DatePicker';
import { getDateDialogRange } from 'utils/dayjs';
import type { DateDialogProps } from './DateDialog.types';

const DateDialogContext = createContext<Pick<DateDialogProps, 'onConfirm' | 'shouldDisableDate'> | null>(null);

function DateDialogActionBar({ className }: PickersActionBarProps) {
    const dialog = useContext(DateDialogContext);
    const { value, setOpen } = usePickerContext();
    const { cancelButtonLabel, okButtonLabel } = usePickerTranslations();
    if (!dialog) return null;

    const canConfirm = value?.isValid() && !dialog.shouldDisableDate?.(value);
    return (
        <DialogActions className={className}>
            <Button onClick={() => setOpen(false)}>{cancelButtonLabel}</Button>
            <Button
                disabled={!canConfirm}
                onClick={() => {
                    if (!value || !canConfirm) return;
                    dialog.onConfirm(value);
                    setOpen(false);
                }}
            >
                {okButtonLabel}
            </Button>
        </DialogActions>
    );
}

function OpenDateDialog({
    onConfirm,
    onCancel,
    shouldDisableDate,
    afterDate,
    initialDate,
    dateRange,
}: Omit<DateDialogProps, 'isOpen'>) {
    const [{ minDate, maxDate }] = useState(() => dateRange ?? getDateDialogRange());
    const firstDate = afterDate && !afterDate.isBefore(minDate, 'day') ? afterDate.add(1, 'day') : minDate;
    const disable = (day: typeof minDate) =>
        day.isBefore(firstDate, 'day') || day.isAfter(maxDate, 'day') || Boolean(shouldDisableDate?.(day));
    const defaultDate = initialDate ?? firstDate;

    return (
        <DateDialogContext.Provider value={{ onConfirm, shouldDisableDate: disable }}>
            <DatePicker
                open
                onClose={onCancel}
                defaultValue={defaultDate}
                minDate={firstDate}
                maxDate={maxDate}
                shouldDisableDate={shouldDisableDate}
                slots={{ actionBar: DateDialogActionBar }}
                slotProps={{ textField: { sx: { display: 'none' } } }}
            />
        </DateDialogContext.Provider>
    );
}

export function DateDialog({ isOpen, ...props }: DateDialogProps) {
    return isOpen ? <OpenDateDialog {...props} /> : null;
}
