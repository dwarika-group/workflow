import { Stack } from '@mui/material';
import { EmployeePicker, OptionPicker, DatePicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import { RANGE_OPTIONS } from 'features/performance/analyze/utility/ranges';
import type { RangeValue } from 'features/performance/analyze/utility/ranges';
import type { AnalyzeDialogProps } from './AnalyzeDialog.types';
import { useAnalyzeDialogViewModel } from './AnalyzeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export function AnalyzeDialog(props: AnalyzeDialogProps) {
    const { isOpen, employeeOptions, canChangeEmployee = true, onApply, onCancel } = props;
    const {
        range,
        date,
        setDate,
        initialRef,
        pickedEmployee,
        setEmployee,
        shouldDisableDate,
        shouldDisableMonth,
        hideOutsideMonth,
        handleRangeChange,
    } = useAnalyzeDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Create report"
            type="create"
            onCancel={onCancel}
            onConfirm={() => {
                if (pickedEmployee) onApply(pickedEmployee, range, date);
            }}
        >
            <ContentDialogState
                valid={isFieldsValid([pickedEmployee])}
                current={{ employee: pickedEmployee, range, date }}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <EmployeePicker
                    pickerMode="single"
                    label="Employee"
                    required
                    value={pickedEmployee}
                    onChange={setEmployee}
                    disabled={!canChangeEmployee}
                    options={employeeOptions}
                />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                    <OptionPicker<RangeValue>
                        sx={{ flex: 1 }}
                        options={RANGE_OPTIONS}
                        value={range.value}
                        onChange={handleRangeChange}
                        label="Range"
                        required
                    />
                    <DatePicker
                        label="From"
                        disableFuture
                        value={date}
                        onChange={(v) => {
                            if (v) setDate(v);
                        }}
                        shouldDisableDate={shouldDisableDate}
                        shouldDisableMonth={shouldDisableMonth}
                        showDaysOutsideCurrentMonth={!hideOutsideMonth}
                    />
                </Stack>
            </Stack>
        </ContentDialog>
    );
}
