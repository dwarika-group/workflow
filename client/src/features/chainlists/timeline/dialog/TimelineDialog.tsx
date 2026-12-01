import { Stack } from '@mui/material';
import { OptionPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import type { TimelineDialogProps } from './TimelineDialog.types';
import { useTimelineDialogViewModel } from './TimelineDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function TimelineDialog(props: TimelineDialogProps) {
    const { isOpen, onCancel, pendingIds } = props;
    const {
        projectId,
        validSelection,
        setProjectId,
        projectIdError,
        projectOptions,
        projectGroupBy,
        initialRef,
        handleSave,
    } = useTimelineDialogViewModel(props);

    return (
        <ContentDialog isOpen={isOpen} title="Select project" type="modify" onCancel={onCancel} onConfirm={handleSave}>
            <ContentDialogState
                valid={isFieldsValid([validSelection])}
                current={{ projectId }}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <OptionPicker
                    fullWidth
                    options={projectOptions}
                    getOptionDisabled={(option) => !!pendingIds?.has(option.value)}
                    value={projectId || null}
                    onChange={setProjectId}
                    groupBy={projectGroupBy}
                    label="Project"
                    required
                    error={projectIdError}
                    helperText={projectIdError ? 'Please select a project.' : ''}
                />
            </Stack>
        </ContentDialog>
    );
}
