import { Stack } from '@mui/material';
import { OptionPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import type { WorkspaceDialogProps } from './WorkspaceDialog.types';
import { useWorkspaceDialogViewModel } from './WorkspaceDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function WorkspaceDialog(props: WorkspaceDialogProps) {
    const { isOpen, onCancel, pendingIds } = props;
    const { blueprintId, validSelection, setBlueprintId, blueprintIdError, blueprintOptions, initialRef, handleSave } =
        useWorkspaceDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Select blueprint"
            type="modify"
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState
                valid={isFieldsValid([validSelection])}
                current={{ blueprintId }}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <OptionPicker
                    fullWidth
                    options={blueprintOptions}
                    getOptionDisabled={(option) => !!pendingIds?.has(option.value)}
                    value={blueprintId || null}
                    onChange={setBlueprintId}
                    label="Blueprint"
                    required
                    error={blueprintIdError}
                    helperText={blueprintIdError ? 'Please select a blueprint.' : ''}
                />
            </Stack>
        </ContentDialog>
    );
}
