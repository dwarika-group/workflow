import { Stack, TextField } from '@mui/material';
import { ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { BlueprintDialogProps } from './BlueprintDialog.types';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, DESCRIPTION_MIN_CHARS, DESCRIPTION_MAX_CHARS } from './BlueprintDialog.model';
import { useBlueprintDialogViewModel } from './BlueprintDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function BlueprintDialog(props: BlueprintDialogProps) {
    const { isOpen, formType = 'create', forceEnable = false, onCancel } = props;
    const {
        name,
        setName,
        description,
        setDescription,
        nameError,
        setNameError,
        descriptionError,
        setDescriptionError,
        fieldErrors,
        clearFieldError,
        initialRef,
        handleSave,
    } = useBlueprintDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={`${formType === 'modify' ? 'Modify' : 'Create'} blueprint`}
            type={formType}
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState
                valid={isFieldsValid([
                    name.trim().length >= NAME_MIN_CHARS && name.trim().length <= NAME_MAX_CHARS,
                    description.trim().length >= DESCRIPTION_MIN_CHARS &&
                        description.trim().length <= DESCRIPTION_MAX_CHARS,
                ])}
                current={{ name, description }}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <TextField
                    required
                    label="Name"
                    placeholder="eg. Employee Onboarding"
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
                <TextField
                    required
                    label="Description"
                    multiline
                    rows={4}
                    fullWidth
                    value={description}
                    onChange={(e) => {
                        setDescription(e.target.value);
                        if (descriptionError) setDescriptionError(false);
                        clearFieldError('description');
                    }}
                    {...fieldErrorProps(
                        fieldErrors,
                        'description',
                        descriptionError,
                        `Description must be between ${DESCRIPTION_MIN_CHARS} and ${DESCRIPTION_MAX_CHARS} characters.`,
                    )}
                    placeholder="Type your description here…"
                    slotProps={{ htmlInput: { maxLength: DESCRIPTION_MAX_CHARS } }}
                />
            </Stack>
        </ContentDialog>
    );
}
