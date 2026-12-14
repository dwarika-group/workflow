import { Box, Stack } from '@mui/material';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { EmployeePicker, FrequencyPicker, ContentDialog, ContentDialogRowList, ConfirmDialog } from 'components';
import { TaskInputRow } from 'features/checklists/dialog/Main/ChecklistDialog';
import { useBlueprintDialogViewModel } from './BlueprintDialog.viewmodel';
import type { BlueprintDialogProps } from './BlueprintDialog.types';
import { APP_SPACING } from 'config/theme';

export default function BlueprintDialog({ isOpen, onClose, onDiscontinue }: BlueprintDialogProps) {
    const {
        frequency,
        setFrequency,
        rowsApi,
        loading,
        disabledIds,
        lockedEmployee,
        discontinueTarget,
        requestDiscontinue,
        cancelDiscontinue,
        confirmDiscontinue,
    } = useBlueprintDialogViewModel(isOpen, onDiscontinue);

    return (
        <>
            <ContentDialog isOpen={isOpen} title="Repeating blueprint" type="preview" onCancel={onClose}>
                <Stack spacing={APP_SPACING}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                        <Box sx={{ flex: 1 }}>
                            <EmployeePicker
                                pickerMode="single"
                                displayMode="preview"
                                value={lockedEmployee}
                                onChange={() => {}}
                                label="Doer"
                                required
                            />
                        </Box>
                        <FrequencyPicker
                            sx={{ flex: 1 }}
                            value={frequency}
                            onChange={setFrequency}
                            label="Frequency"
                            required
                        />
                    </Stack>
                    <ContentDialogRowList
                        rows={rowsApi.rows}
                        scrollRef={rowsApi.scrollRef}
                        innerRef={rowsApi.innerRef}
                        getRowKey={(rule) => rule.id}
                        loading={loading}
                        loadingText="Loading your tasks..."
                        emptyText="No repeating tasks"
                        renderRow={(rule, index) => (
                            <TaskInputRow
                                index={index}
                                value={rule.name}
                                disabled
                                actionEnabled={!disabledIds.has(rule.id)}
                                actionLabel="Discontinue"
                                actionIcon={<SyncDisabledIcon fontSize="inherit" />}
                                onAction={() => requestDiscontinue(rule)}
                            />
                        )}
                    />
                </Stack>
            </ContentDialog>
            <ConfirmDialog
                isOpen={discontinueTarget !== null}
                itemPresent={rowsApi.rows.some(({ id }) => id === discontinueTarget?.id)}
                description="Do you really want to discontinue this rule?"
                onCancel={cancelDiscontinue}
                onConfirm={confirmDiscontinue}
            />
        </>
    );
}
