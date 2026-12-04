import { Stack, TextField } from '@mui/material';
import { ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { DateStatusRows } from 'features/timetables/shared/dialog/DateStatusRows';
import type { OfficeDialogProps } from './OfficeDialog.types';
import { STATUS_OPTIONS, MIN_NOTE_CHARS } from './OfficeDialog.model';
import { useOfficeDialogViewModel } from './OfficeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function OfficeDialog(props: OfficeDialogProps) {
    const { isOpen, title, singleRow, forceEnable, onCancel } = props;
    const {
        note,
        setNote,
        dateRows,
        noteError,
        setNoteError,
        noteServerError,
        setNoteServerError,
        initialRef,
        currentSnapshot,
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
                valid={isFieldsValid([note.trim().length >= MIN_NOTE_CHARS, dateRows.entries.length > 0])}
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
                <DateStatusRows dateRows={dateRows} statusOptions={STATUS_OPTIONS} singleRow={singleRow} />
            </Stack>
        </ContentDialog>
    );
}
