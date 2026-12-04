import { useState } from 'react';
import { DateCalendar, LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import type { Dayjs } from 'dayjs';
import { ContentDialog, DatePicker } from 'components';
import type { DatePickerProps } from 'components';
import dayjs from 'utils/dayjs';

export function DateStatusRangePicker({
    onRangeChange,
    shouldDisableDate,
    minDate,
    maxDate,
    ...props
}: Pick<DatePickerProps, 'label' | 'slotProps' | 'shouldDisableDate' | 'minDate' | 'maxDate'> & {
    onRangeChange: (first: Dayjs, last: Dayjs) => void;
}) {
    const [open, setOpen] = useState(false);
    const [start, setStart] = useState<Dayjs | null>(null);
    const close = () => {
        setOpen(false);
        setStart(null);
    };
    const append = (first: Dayjs, last: Dayjs) => {
        close();
        onRangeChange(first, last);
    };

    return (
        <>
            <DatePicker
                {...props}
                open={false}
                onOpen={() => setOpen(true)}
                value={null}
                minDate={minDate}
                maxDate={maxDate}
                shouldDisableDate={shouldDisableDate}
                onChange={(date, context) => {
                    if (date && !context.validationError) append(date, date);
                }}
            />
            <ContentDialog
                isOpen={open}
                title={start ? 'Select an end date' : 'Select a start date'}
                onCancel={close}
                onConfirm={() => {
                    if (start) append(start, start);
                }}
                skipDirtyCheck
                confirmDisabled={!start}
                confirmLabel="Add one date"
                maxWidth="xs"
                sx={{ '& .MuiDialogContent-root': { p: 0 } }}
            >
                <LocalizationProvider dateAdapter={AdapterDayjs}>
                    <DateCalendar
                        value={start}
                        referenceDate={dayjs().startOf('day')}
                        views={['day']}
                        minDate={minDate}
                        maxDate={maxDate}
                        shouldDisableDate={shouldDisableDate}
                        onChange={(date) => {
                            if (!date) return;
                            if (start) append(start, date);
                            else setStart(date);
                        }}
                        sx={{ maxWidth: '100%' }}
                    />
                </LocalizationProvider>
            </ContentDialog>
        </>
    );
}
