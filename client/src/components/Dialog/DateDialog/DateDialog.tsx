import type { Dayjs } from 'dayjs';
import { DatePicker } from 'components/Picker/DatePicker';
import { getDateDialogRange } from 'utils/dayjs';
import type { DateDialogProps } from './DateDialog.types';

export function DateDialog({ isOpen, onConfirm, onCancel, shouldDisableDate }: DateDialogProps) {
    const { minDate, maxDate } = getDateDialogRange();

    return (
        <DatePicker
            open={isOpen}
            onClose={onCancel}
            onAccept={(v: Dayjs | null) => v && onConfirm(v)}
            defaultValue={minDate}
            minDate={minDate}
            maxDate={maxDate}
            shouldDisableDate={shouldDisableDate}
            slotProps={{ textField: { sx: { display: 'none' } } }}
        />
    );
}
