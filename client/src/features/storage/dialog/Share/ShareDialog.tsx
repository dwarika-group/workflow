import { Box, Collapse, Divider, Stack } from '@mui/material';
import {
    ContentDialog,
    ContentDialogState,
    CopyField,
    EmployeePicker,
    SectionLabel,
    SettingToggleRow,
} from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { APP_SPACING } from 'config/theme';
import { FILE_LINK_LABEL, SHARE_SETTINGS } from './ShareDialog.model';
import type { ShareSettingKey } from './ShareDialog.model';
import type { ShareDialogProps } from './ShareDialog.types';
import { useShareDialogViewModel } from './ShareDialog.viewmodel';

export default function ShareDialog(props: ShareDialogProps) {
    const { isOpen, file, forceEnable = false, onCancel } = props;
    const {
        draft,
        initialRef,
        fieldErrors,
        options,
        selected,
        setSelected,
        setPublic,
        link,
        copiedFields,
        copyToClipboard,
        handleSave,
    } = useShareDialogViewModel(props);

    const bindings: Record<ShareSettingKey, { checked: boolean; onChange: (checked: boolean) => void }> = {
        publicLink: { checked: draft.isPublic, onChange: setPublic },
    };

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Share file"
            type="modify"
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState valid current={draft} initialRef={initialRef} />
            <Stack sx={{ gap: { xs: 1.5, sm: 3 } }} divider={<Divider sx={{ mx: { xs: -1.5, sm: -3 } }} />}>
                <Stack spacing={APP_SPACING}>
                    <EmployeePicker
                        pickerMode="multiple"
                        displayMode="modify"
                        label="Recipients"
                        value={selected}
                        onChange={setSelected}
                        options={options}
                        filterIds={[file.employee_id]}
                        filterMode="removed"
                        {...fieldErrorProps(fieldErrors, 'recipient_ids', false, '')}
                    />
                    <Collapse in={draft.isPublic} unmountOnExit>
                        <CopyField
                            label={FILE_LINK_LABEL}
                            value={link}
                            copied={copiedFields.has(FILE_LINK_LABEL)}
                            copy={copyToClipboard}
                        />
                    </Collapse>
                </Stack>
                <Box>
                    <SectionLabel>Settings</SectionLabel>
                    <Stack spacing={APP_SPACING}>
                        {SHARE_SETTINGS.map((setting) => (
                            <SettingToggleRow
                                key={setting.key}
                                checked={bindings[setting.key].checked}
                                onChange={bindings[setting.key].onChange}
                                label={setting.name}
                                description={setting.description}
                            />
                        ))}
                    </Stack>
                </Box>
            </Stack>
        </ContentDialog>
    );
}
