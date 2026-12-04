import { Stack, TextField } from '@mui/material';
import { EmployeePicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { DateStatusRows } from 'features/timetables/shared/dialog/DateStatusRows';
import type { LeaveDialogProps } from './LeaveDialog.types';
import { STATUS_OPTIONS, MIN_NOTE_CHARS } from './LeaveDialog.model';
import { useLeaveDialogViewModel } from './LeaveDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function LeaveDialog(props: LeaveDialogProps) {
    const { isOpen, title, employees, singleRow, forceEnable, lockEmployee, onCancel } = props;
    const {
        employee,
        setEmployee,
        note,
        setNote,
        dateRows,
        errors,
        setErrors,
        sharedServerErrors,
        clearSharedServerError,
        initialRef,
        currentSnapshot,
        handleConfirm,
    } = useLeaveDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={title ?? 'Create leave'}
            type={singleRow ? 'modify' : 'create'}
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={handleConfirm}
        >
            <ContentDialogState
                valid={isFieldsValid([employee, note.trim().length >= MIN_NOTE_CHARS, dateRows.entries.length > 0])}
                current={currentSnapshot}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <EmployeePicker
                    pickerMode="single"
                    label="Employee"
                    required
                    value={employee}
                    disabled={lockEmployee}
                    onChange={(v) => {
                        setEmployee(v);
                        if (errors.employee) setErrors((p) => ({ ...p, employee: false }));
                        clearSharedServerError('employee_id');
                    }}
                    {...fieldErrorProps(
                        sharedServerErrors,
                        'employee_id',
                        errors.employee,
                        'Please select an employee.',
                    )}
                    options={employees}
                />
                <TextField
                    required
                    label="Note"
                    placeholder="eg. Sick leave"
                    value={note}
                    {...fieldErrorProps(
                        sharedServerErrors,
                        'note',
                        errors.note,
                        note.trim() ? `Note must be at least ${MIN_NOTE_CHARS} characters.` : 'Please add a note.',
                    )}
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                    onChange={(e) => {
                        setNote(e.target.value);
                        if (errors.note) setErrors((p) => ({ ...p, note: false }));
                        clearSharedServerError('note');
                    }}
                />
                <DateStatusRows dateRows={dateRows} statusOptions={STATUS_OPTIONS} singleRow={singleRow} />
            </Stack>
        </ContentDialog>
    );
}
