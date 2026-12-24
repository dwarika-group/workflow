import { Stack, TextField } from '@mui/material';
import type { Dayjs } from 'dayjs';
import {
    OptionPicker,
    FrequencyPicker,
    TimePicker,
    DatePicker,
    ContentDialog,
    ContentDialogState,
    isFieldsValid,
    FieldRow,
} from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { isRepeatStartDisabled } from 'utils/repeatStart';
import type { RepeatingDialogProps } from './RepeatingDialog.types';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, TIME_OPTIONS } from './RepeatingDialog.model';
import { useRepeatingDialogViewModel } from './RepeatingDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function RepeatingDialog(props: RepeatingDialogProps) {
    const { isOpen, onCancel } = props;
    const {
        isView,
        projectId,
        setProjectId,
        projectOptions,
        name,
        setName,
        frequency,
        setFrequency,
        date,
        setDate,
        time,
        setTime,
        projectIdError,
        nameError,
        dateError,
        timeError,
        nameServerError,
        setNameServerError,
        limitReached,
        dirtySnapshot,
        initialRef,
        handleSave,
    } = useRepeatingDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={isView ? 'Preview repeating chaintask' : 'Create repeating chaintask'}
            type="create"
            onCancel={onCancel}
            onConfirm={isView ? undefined : handleSave}
        >
            {!isView && (
                <ContentDialogState
                    valid={isFieldsValid([
                        !!projectId,
                        name.trim().length >= NAME_MIN_CHARS && name.trim().length <= NAME_MAX_CHARS,
                        !!date,
                        !!time,
                        !limitReached,
                    ])}
                    current={dirtySnapshot}
                    initialRef={initialRef}
                />
            )}
            <Stack spacing={APP_SPACING}>
                <TextField
                    required={!isView}
                    label="Name"
                    placeholder="eg. Monthly payroll review"
                    fullWidth
                    value={name}
                    disabled={isView}
                    onChange={(e) => {
                        setName(e.target.value);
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
                    fullWidth
                    options={projectOptions}
                    value={projectId || null}
                    onChange={setProjectId}
                    label="Project"
                    required={!isView}
                    disabled={isView}
                    error={projectIdError}
                    helperText={projectIdError ? 'Please select a project.' : ''}
                />
                <FieldRow columns={3}>
                    <FrequencyPicker
                        value={frequency}
                        onChange={setFrequency}
                        label="Frequency"
                        required={!isView}
                        disabled={isView}
                        error={limitReached}
                        helperText={limitReached ? 'Repeating chaintask limit reached for this frequency.' : ''}
                    />
                    <DatePicker
                        disablePast={!isView}
                        shouldDisableDate={isView ? undefined : isRepeatStartDisabled}
                        value={date}
                        onChange={(v: Dayjs | null) => setDate(v)}
                        label="Date"
                        disabled={isView}
                        slotProps={{
                            textField: {
                                required: !isView,
                                error: dateError,
                                helperText: dateError ? 'Please select a date.' : '',
                            },
                        }}
                    />
                    <TimePicker
                        options={TIME_OPTIONS}
                        date={date}
                        value={time}
                        onChange={setTime}
                        label="Time"
                        required={!isView}
                        disabled={isView}
                        error={timeError}
                        helperText={timeError ? 'Please select a time.' : ''}
                    />
                </FieldRow>
            </Stack>
        </ContentDialog>
    );
}
