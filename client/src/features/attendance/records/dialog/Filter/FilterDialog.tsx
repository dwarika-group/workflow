import { Box, Stack } from '@mui/material';
import { EmployeePicker, OptionPicker, YearPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import type { FilterDialogProps } from './FilterDialog.types';
import { MONTH_OPTIONS } from './FilterDialog.model';
import { useFilterDialogViewModel } from './FilterDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function FilterDialog(props: FilterDialogProps) {
    const { isOpen, canChangeEmployee, employeeOptions, deviceOptions, onCancel } = props;
    const {
        employee,
        setEmployee,
        device,
        setDevice,
        month,
        setMonth,
        year,
        setYear,
        initialRef,
        deviceError,
        handleConfirm,
    } = useFilterDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Create report"
            type="create"
            confirmLabel="Save"
            onConfirm={handleConfirm}
            onCancel={onCancel}
        >
            <ContentDialogState
                valid={isFieldsValid([employee, device, month, year])}
                current={{ employee, device, month, year }}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        gap: APP_SPACING,
                    }}
                >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <OptionPicker
                            fullWidth
                            required
                            label="Device"
                            options={deviceOptions.map((d) => ({ label: d.name, value: d.id }))}
                            value={device?.id ?? null}
                            onChange={(id) => setDevice(deviceOptions.find((d) => d.id === id) ?? null)}
                            error={deviceError}
                            helperText={deviceError ? 'Please select a device.' : ''}
                        />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <EmployeePicker
                            pickerMode="single"
                            required
                            label="Employee"
                            options={employeeOptions}
                            value={employee}
                            onChange={setEmployee}
                            disabled={!canChangeEmployee}
                        />
                    </Box>
                </Box>
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        gap: APP_SPACING,
                    }}
                >
                    <OptionPicker
                        fullWidth
                        required
                        label="Month"
                        options={MONTH_OPTIONS}
                        value={month}
                        onChange={setMonth}
                    />
                    <YearPicker fullWidth required value={year} onChange={setYear} />
                </Box>
            </Stack>
        </ContentDialog>
    );
}
