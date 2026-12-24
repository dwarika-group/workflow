import { Stack } from '@mui/material';
import { OptionPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import type { DayStatus } from 'features/timetables/shared/utility/types';
import { STATUS_OPTIONS } from './TimetableDialog.model';
import type { TimetableDialogProps } from './TimetableDialog.types';
import { useTimetableDialogViewModel } from './TimetableDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function TimetableDialog(props: TimetableDialogProps) {
    const { isOpen, title, forceEnable, onConfirm, onCancel } = props;
    const { value, setValue, initialRef } = useTimetableDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={title}
            type="modify"
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={() => onConfirm(value)}
        >
            <ContentDialogState valid={isFieldsValid([value])} current={value} initialRef={initialRef} />
            <Stack spacing={APP_SPACING}>
                <OptionPicker<DayStatus>
                    options={STATUS_OPTIONS}
                    value={value}
                    onChange={setValue}
                    label="Status"
                    required
                />
            </Stack>
        </ContentDialog>
    );
}
