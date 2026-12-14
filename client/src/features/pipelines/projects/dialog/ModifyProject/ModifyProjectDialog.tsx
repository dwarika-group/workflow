import { Collapse, Stack, TextField } from '@mui/material';
import { ContentDialog, ContentDialogState, isFieldsValid, EmployeePicker, OptionPicker } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { ModifyProjectDialogProps, ProjectDoerMode } from './ModifyProjectDialog.types';
import { NAME_MIN_CHARS, NAME_MAX_CHARS } from 'features/pipelines/projects/dialog/Project/ProjectDialog.model';
import { useModifyProjectDialogViewModel } from './ModifyProjectDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

const DOER_MODE_OPTIONS: { value: ProjectDoerMode; label: string }[] = [
    { value: 'EVERYONE', label: 'Everyone' },
    { value: 'WHITELIST', label: 'Whitelist' },
    { value: 'BLACKLIST', label: 'Blacklist' },
];

export default function ModifyProjectDialog(props: ModifyProjectDialogProps) {
    const { isOpen, forceEnable = false, onCancel } = props;
    const {
        name,
        setName,
        nameError,
        setNameError,
        nameServerError,
        setNameServerError,
        doerMode,
        handleDoerModeChange,
        doerOptions,
        doers,
        setDoers,
        doersError,
        initialRef,
        handleSave,
    } = useModifyProjectDialogViewModel(props);

    const doerListEnabled = doerMode !== 'EVERYONE';

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Modify project"
            type="modify"
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState
                valid={isFieldsValid([
                    name.trim().length >= NAME_MIN_CHARS && name.trim().length <= NAME_MAX_CHARS,
                    !doerListEnabled || doers.length > 0,
                ])}
                current={{
                    name,
                    doerMode,
                    doerIds: [...doers.map((d) => d.id)].sort(),
                }}
                initialRef={initialRef}
            />
            <Stack>
                <Stack direction="row" spacing={APP_SPACING}>
                    <TextField
                        required
                        label="Name"
                        placeholder="eg. Project X"
                        fullWidth
                        autoFocus
                        value={name}
                        onChange={(e) => {
                            setName(e.target.value);
                            if (nameError) setNameError(false);
                            if (nameServerError) setNameServerError(undefined);
                        }}
                        {...fieldErrorProps(
                            { name: nameServerError },
                            'name',
                            nameError,
                            `Name must be between ${NAME_MIN_CHARS} and ${NAME_MAX_CHARS} characters.`,
                        )}
                        slotProps={{ htmlInput: { maxLength: NAME_MAX_CHARS } }}
                    />
                    <OptionPicker
                        required
                        fullWidth
                        label="Doer Access"
                        options={DOER_MODE_OPTIONS}
                        value={doerMode}
                        onChange={handleDoerModeChange}
                    />
                </Stack>
                <Collapse in={doerListEnabled} unmountOnExit>
                    <Stack sx={{ pt: APP_SPACING }}>
                        <EmployeePicker
                            pickerMode="multiple"
                            label="Doers"
                            required
                            error={doersError}
                            helperText={doersError ? 'Select at least one doer.' : ''}
                            value={doers}
                            onChange={setDoers}
                            options={doerOptions}
                        />
                    </Stack>
                </Collapse>
            </Stack>
        </ContentDialog>
    );
}
