import type { KeyboardEvent } from 'react';
import { Stack, TextField } from '@mui/material';
import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import {
    OptionPicker,
    DatePicker,
    ContentDialog,
    ContentDialogRowList,
    useContentDialogField,
    ContentDialogState,
    isFieldsValid,
} from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { CustomTimetableStatus } from 'features/timetables/shared/utility/types';
import type { OfficeDialogProps, OfficeRow } from './OfficeDialog.types';
import { STATUS_OPTIONS, MIN_NOTE_CHARS } from './OfficeDialog.model';
import { useOfficeDialogViewModel } from './OfficeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

interface OfficeDialogRowProps {
    index: number;
    row: OfficeRow;
    canRemove: boolean;
    error: boolean;
    serverErrors?: Record<string, string>;
    onDateChange: (index: number, value: Dayjs | null) => void;
    onStatusChange: (index: number, value: CustomTimetableStatus) => void;
    onRemove: (index: number) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
    shouldDisableDate: (day: Dayjs) => boolean;
}

function OfficeDialogRow({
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
}: OfficeDialogRowProps) {
    useContentDialogField(row.date !== null);

    return (
        <Stack direction="row" spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <OptionPicker<CustomTimetableStatus>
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

export default function OfficeDialog(props: OfficeDialogProps) {
    const { isOpen, title, singleRow, forceEnable, onCancel } = props;
    const {
        note,
        setNote,
        rowsApi,
        noteError,
        setNoteError,
        rowServerErrors,
        noteServerError,
        setNoteServerError,
        initialRef,
        currentSnapshot,
        handleRemoveRow,
        handleDateChange,
        handleStatusChange,
        shouldDisableDateForRow,
        handleConfirm,
    } = useOfficeDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={title ?? 'Create closure'}
            type={singleRow ? 'modify' : 'create'}
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={handleConfirm}
        >
            <ContentDialogState
                valid={isFieldsValid([note.trim().length >= MIN_NOTE_CHARS])}
                current={currentSnapshot}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <TextField
                    label="Note"
                    placeholder="eg. Office renovation"
                    value={note}
                    required
                    {...fieldErrorProps(
                        { note: noteServerError },
                        'note',
                        noteError,
                        note.trim()
                            ? `Note must be at least ${MIN_NOTE_CHARS} characters.`
                            : 'Please add a description.',
                    )}
                    slotProps={{ htmlInput: { maxLength: 100 } }}
                    onChange={(e) => {
                        setNote(e.target.value);
                        if (noteError) setNoteError(false);
                        if (noteServerError) setNoteServerError(undefined);
                    }}
                />
                <ContentDialogRowList
                    rows={rowsApi.rows}
                    scrollRef={rowsApi.scrollRef}
                    innerRef={rowsApi.innerRef}
                    renderRow={(row, index) => (
                        <OfficeDialogRow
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
