import { Stack, TextField } from '@mui/material';
import { ContentDialog, ContentDialogState, DatePicker } from 'components';
import { APP_SPACING } from 'config/theme';
import { MAX_REMARKS_CHARS, useChecklistRemarksViewModel } from './ChecklistRemarksDialog.viewmodel';
import type { ChecklistRemarksDraft } from './ChecklistRemarksDialog.model';

export type { ChecklistRemarksDraft } from './ChecklistRemarksDialog.model';

export function ChecklistRemarksDialog({
    draft,
    isOpen,
    employeeId,
    onCancel,
    onSave,
}: {
    draft: ChecklistRemarksDraft;
    isOpen: boolean;
    employeeId: string;
    onCancel: () => void;
    onSave: (draft: ChecklistRemarksDraft, values: NonNullable<ChecklistRemarksDraft['values']>) => void;
}) {
    const {
        title,
        remarksRequired,
        postponing,
        calendar,
        date,
        dateValid,
        setDate,
        shouldDisableDate,
        remarks,
        setRemarks,
        savedRemarks,
        savedRemarkChanged,
        current,
        values,
        valid,
        initialRef,
    } = useChecklistRemarksViewModel(draft, employeeId);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={title}
            type="modify"
            skipDirtyCheck={draft.type === 'revision'}
            onCancel={onCancel}
            onConfirm={() => valid && onSave(draft, values)}
        >
            <ContentDialogState valid={valid} current={current} initialRef={initialRef} />
            <Stack spacing={APP_SPACING}>
                {postponing && (
                    <DatePicker
                        label="Date"
                        minDate={calendar.minDate}
                        maxDate={calendar.maxDate}
                        shouldDisableDate={shouldDisableDate}
                        value={date}
                        onChange={setDate}
                        slotProps={{
                            textField: {
                                error: !!date && !dateValid,
                                helperText: date && !dateValid ? 'Choose an available date.' : '',
                            },
                        }}
                    />
                )}
                <TextField
                    label="Remarks"
                    required={remarksRequired}
                    multiline
                    rows={3}
                    fullWidth
                    value={remarks}
                    onChange={(event) => setRemarks(event.target.value.slice(0, MAX_REMARKS_CHARS))}
                    placeholder="Type your remarks here…"
                    helperText={
                        savedRemarkChanged
                            ? savedRemarks
                                ? `Latest saved remark: ${savedRemarks}`
                                : 'The saved remark was cleared.'
                            : undefined
                    }
                    slotProps={{
                        htmlInput: { maxLength: MAX_REMARKS_CHARS },
                        formHelperText: { sx: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } },
                    }}
                />
            </Stack>
        </ContentDialog>
    );
}
