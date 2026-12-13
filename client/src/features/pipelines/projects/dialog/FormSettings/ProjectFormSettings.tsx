import { Box, CircularProgress, Typography } from '@mui/material';
import { ContentDialog, OptionPicker } from 'components';
import FormSettingsDialog from './FormSettingsDialog';
import type { useProjectFormSettings } from './ProjectFormSettings.viewmodel';

export default function ProjectFormSettings({
    vm,
    canEdit,
}: {
    vm: ReturnType<typeof useProjectFormSettings>;
    canEdit: boolean;
}) {
    const { projectId, open, loading, entries, entry, restored, baseline, nextSerialNumber, close, select, save } = vm;
    if (!projectId) return null;

    if (!entry) {
        return (
            <ContentDialog isOpen={open} title="Form settings" type="preview" onCancel={close}>
                <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 144 }}>
                    {loading ? (
                        <CircularProgress size={28} />
                    ) : (
                        <Typography color="text.secondary">No forms are available for this project.</Typography>
                    )}
                </Box>
            </ContentDialog>
        );
    }

    return (
        <FormSettingsDialog
            key={`${projectId}:${entry.blueprint_id}`}
            isOpen={open}
            projectId={projectId}
            blueprintId={entry.blueprint_id}
            form={entry.form}
            nextSerialNumber={nextSerialNumber}
            formSetting={restored ?? baseline}
            baseline={baseline}
            forceEnable={restored !== null}
            canEdit={canEdit}
            onSaveSettings={save}
            onCancel={close}
            renderBlueprintPicker={(dirty) =>
                entries.length > 1 && (
                    <OptionPicker
                        label="Blueprint"
                        value={entry.blueprint_id}
                        options={entries.map(({ blueprint_id, name }) => ({ value: blueprint_id, label: name }))}
                        onChange={select}
                        disabled={dirty}
                        fullWidth
                    />
                )
            }
        />
    );
}
