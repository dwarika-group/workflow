import type { KeyboardEvent } from 'react';
import { Stack, TextField } from '@mui/material';
import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import {
    EmployeePicker,
    OptionPicker,
    DatePicker,
    ContentDialog,
    ContentDialogRowList,
    useContentDialogField,
    ContentDialogState,
    isFieldsValid,
} from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { LeaveStatus, LeaveDialogProps, LeaveRow } from './LeaveDialog.types';
import { STATUS_OPTIONS, MIN_NOTE_CHARS } from './LeaveDialog.model';
import { useLeaveDialogViewModel } from './LeaveDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

interface LeaveDialogRowProps {
    index: number;
    row: LeaveRow;
    canRemove: boolean;
    error: boolean;
    serverErrors?: Record<string, string>;
    onDateChange: (index: number, value: Dayjs | null) => void;
    onStatusChange: (index: number, value: LeaveStatus) => void;
    onRemove: (index: number) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
    shouldDisableDate: (day: Dayjs) => boolean;
}

function LeaveDialogRow({
    index,
    row,
    canRemove,
    error,
    serverErrors,
    onDateChange,
    onStatusChange,
    onRemove,
    onKeyDown,
    setInputRef,
    shouldDisableDate,
}: LeaveDialogRowProps) {
    useContentDialogField(row.date !== null);

    return (
        <Stack direction="row" spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <OptionPicker<LeaveStatus>
                sx={{ width: 112, flexShrink: 0 }}
                options={STATUS_OPTIONS}
                value={row.status}
                onChange={(v) => onStatusChange(index, v)}
                label={`Status ${index + 1}`}
                required
                {...fieldErrorProps(serverErrors, 'status', false, '')}
            />
            <DatePicker
                label={`Date ${index + 1}`}
                value={row.date}
                disablePast
                maxDate={dayjs().endOf('year')}
                onChange={(v) => onDateChange(index, v)}
                shouldDisableDate={shouldDisableDate}
                onDelete={() => onRemove(index)}
                deleteLabel="Remove"
                deleteDisabled={!canRemove}
                slotProps={{
                    textField: {
                        ...fieldErrorProps(serverErrors, 'date', error, 'Please select a date.'),
                        inputRef: (el) => setInputRef(index, el),
                        onKeyDown: (e) => onKeyDown(e as KeyboardEvent<HTMLDivElement>, index),
                    },
                }}
            />
        </Stack>
    );
}

export default function LeaveDialog(props: LeaveDialogProps) {
    const { isOpen, title, employees, singleRow, forceEnable, lockEmployee, onCancel } = props;
    const {
        employee,
        setEmployee,
        note,
        setNote,
        rowsApi,
        errors,
        setErrors,
        rowServerErrors,
        sharedServerErrors,
        clearSharedServerError,
        initialRef,
        currentSnapshot,
        handleRemoveRow,
        handleDateChange,
        handleStatusChange,
        shouldDisableDateForRow,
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
                valid={isFieldsValid([employee, note.trim().length >= MIN_NOTE_CHARS])}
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
                <ContentDialogRowList
                    rows={rowsApi.rows}
                    scrollRef={rowsApi.scrollRef}
                    innerRef={rowsApi.innerRef}
                    renderRow={(row, index) => (
                        <LeaveDialogRow
                            index={index}
                            row={row}
                            canRemove={!singleRow && rowsApi.rows.length > 1}
                            error={rowsApi.rowErrors[index]}
                            serverErrors={rowServerErrors[index]}
                            onDateChange={handleDateChange}
                            onStatusChange={handleStatusChange}
                            onRemove={handleRemoveRow}
                            onKeyDown={rowsApi.handleRowKeyDown}
                            setInputRef={(i, el) => {
                                rowsApi.inputRefs.current[i] = el;
                            }}
                            shouldDisableDate={(day) => shouldDisableDateForRow(index, day)}
                        />
                    )}
                />
            </Stack>
        </ContentDialog>
    );
}
