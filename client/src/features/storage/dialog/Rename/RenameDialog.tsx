import { TextField } from '@mui/material';
import { ContentDialog, ContentDialogState } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, isValidFileName } from './RenameDialog.model';
import type { RenameDialogProps } from './RenameDialog.types';
import { useRenameDialogViewModel } from './RenameDialog.viewmodel';

export default function RenameDialog(props: RenameDialogProps) {
    const { isOpen, forceEnable = false, onCancel } = props;
    const { name, setName, nameError, setNameError, fieldErrors, clearFieldError, initialRef, handleSave } =
        useRenameDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Rename file"
            type="modify"
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState valid={isValidFileName(name)} current={{ name }} initialRef={initialRef} />
            <TextField
                required
                label="Name"
                placeholder="eg. Quarterly report.pdf"
                fullWidth
                autoFocus
                value={name}
                onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(false);
                    clearFieldError('name');
                }}
                {...fieldErrorProps(
                    fieldErrors,
                    'name',
                    nameError,
                    `Name must be between ${NAME_MIN_CHARS} and ${NAME_MAX_CHARS} characters.`,
                )}
                slotProps={{ htmlInput: { maxLength: NAME_MAX_CHARS } }}
            />
        </ContentDialog>
    );
}
