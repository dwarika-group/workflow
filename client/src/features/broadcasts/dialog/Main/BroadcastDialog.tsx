import { Box, Collapse, Divider, Stack, TextField } from '@mui/material';
import dayjs from 'utils/dayjs';
import { SectionLabel, SettingToggleRow, FrequencyPicker } from 'components';
import { EmployeePicker, TimePicker, DatePicker, ContentDialog, FieldValidity, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { isRepeatStartDisabled, repeatStartOrNull } from 'utils/repeatStart';
import type { BroadcastDialogProps } from './BroadcastDialog.types';
import { MIN_CHARS, MAX_CHARS, TIME_OPTIONS, BROADCAST_SETTINGS } from './BroadcastDialog.model';
import type { BroadcastSettingKey } from './BroadcastDialog.model';
import { useBroadcastDialogViewModel } from './BroadcastDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function BroadcastDialog(props: BroadcastDialogProps) {
    const { isOpen, onCancel } = props;
    const {
        isView,
        recipients,
        setRecipients,
        viewRecipients,
        sendToEveryone,
        setSendToEveryone,
        includeFamily,
        setIncludeFamily,
        content,
        setContent,
        repeat,
        setRepeat,
        frequency,
        setFrequency,
        scheduleForLater,
        setScheduleForLater,
        scheduleDate,
        setScheduleDate,
        scheduleTime,
        setScheduleTime,
        recipientsError,
        setRecipientsError,
        contentError,
        setContentError,
        scheduleDateError,
        setScheduleDateError,
        scheduleTimeError,
        setScheduleTimeError,
        fieldErrors,
        clearFieldError,
        handleSend,
    } = useBroadcastDialogViewModel(props);

    const bindings: Record<
        BroadcastSettingKey,
        { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }
    > = {
        sendToEveryone: {
            checked: sendToEveryone,
            onChange: (checked) => {
                setSendToEveryone(checked);
                if (checked) {
                    setRecipients([]);
                    setRecipientsError(false);
                }
            },
        },
        repeat: {
            checked: repeat,
            onChange: (checked) => {
                setRepeat(checked);
                if (checked) {
                    setScheduleForLater(true);
                    setScheduleDate(repeatStartOrNull(scheduleDate));
                }
            },
        },
        scheduleForLater: {
            checked: scheduleForLater,
            disabled: repeat,
            onChange: (checked) => {
                setScheduleForLater(checked);
                if (!checked) {
                    setScheduleDate(dayjs());
                    setScheduleTime(null);
                    setScheduleDateError(false);
                    setScheduleTimeError(false);
                }
            },
        },
        includeFamily: { checked: includeFamily, onChange: setIncludeFamily },
    };

    return (
        <ContentDialog
            isOpen={isOpen}
            title={`${isView ? 'Preview' : 'Create'} broadcast`}
            onCancel={onCancel}
            onConfirm={isView ? undefined : handleSend}
        >
            <FieldValidity
                valid={isFieldsValid([
                    sendToEveryone || recipients.length > 0,
                    content.trim().length >= MIN_CHARS && content.length <= MAX_CHARS,
                    !scheduleForLater || !!scheduleDate,
                    !scheduleForLater || !!scheduleTime,
                ])}
            />
            <Stack sx={{ gap: { xs: 1.5, sm: 3 } }} divider={<Divider sx={{ mx: { xs: -1.5, sm: -3 } }} />}>
                <Stack spacing={APP_SPACING}>
                    <Collapse in={!sendToEveryone} unmountOnExit>
                        <EmployeePicker
                            pickerMode="multiple"
                            displayMode={isView ? 'preview' : 'create'}
                            names={isView ? viewRecipients : undefined}
                            value={recipients}
                            onChange={(v) => {
                                setRecipients(v);
                                if (recipientsError) setRecipientsError(false);
                                clearFieldError('recipients');
                            }}
                            label="Recipients"
                            required={!isView && !sendToEveryone}
                            {...fieldErrorProps(fieldErrors, 'recipients', recipientsError, '')}
                        />
                    </Collapse>
                    <Collapse in={scheduleForLater} unmountOnExit>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                            <FrequencyPicker
                                sx={{ flex: 1 }}
                                value={repeat ? frequency : null}
                                onChange={setFrequency}
                                disabled={isView || !repeat}
                                required={!isView}
                            />
                            <DatePicker
                                shouldDisableDate={repeat && !isView ? isRepeatStartDisabled : undefined}
                                minDate={isView ? undefined : dayjs()}
                                maxDate={isView ? undefined : dayjs().add(11, 'months')}
                                value={scheduleDate}
                                disabled={isView}
                                onChange={(v) => {
                                    setScheduleDate(v);
                                    if (scheduleDateError) setScheduleDateError(false);
                                    clearFieldError('scheduled_at');
                                }}
                                slotProps={{
                                    textField: {
                                        required: !isView,
                                        ...fieldErrorProps(
                                            fieldErrors,
                                            'scheduled_at',
                                            scheduleDateError,
                                            'Please select a date.',
                                        ),
                                    },
                                }}
                            />
                            <TimePicker
                                sx={{ flex: 1 }}
                                options={TIME_OPTIONS}
                                date={scheduleDate}
                                value={scheduleTime}
                                disabled={isView}
                                onChange={(v) => {
                                    setScheduleTime(v);
                                    if (scheduleTimeError) setScheduleTimeError(false);
                                }}
                                label="Time"
                                required={!isView}
                                error={scheduleTimeError}
                                helperText={scheduleTimeError ? 'Please select a time.' : ''}
                            />
                        </Stack>
                    </Collapse>
                    <TextField
                        required={!isView}
                        label="Message"
                        multiline
                        rows={6}
                        fullWidth
                        value={content}
                        disabled={isView}
                        onChange={(e) => {
                            setContent(e.target.value.slice(0, MAX_CHARS));
                            if (contentError) setContentError(false);
                            clearFieldError('message');
                        }}
                        placeholder="Type your message here…"
                        {...fieldErrorProps(
                            fieldErrors,
                            'message',
                            contentError,
                            content.length > MAX_CHARS
                                ? `Message cannot exceed ${MAX_CHARS} characters.`
                                : content.trim().length > 0
                                  ? `Message must be at least ${MIN_CHARS} characters.`
                                  : 'Please enter a message.',
                        )}
                        slotProps={{ htmlInput: { maxLength: MAX_CHARS } }}
                    />
                </Stack>
                <Box>
                    <SectionLabel>Settings</SectionLabel>
                    <Stack spacing={APP_SPACING}>
                        {BROADCAST_SETTINGS.map((setting) => (
                            <SettingToggleRow
                                key={setting.key}
                                checked={bindings[setting.key].checked}
                                disabled={isView || !!bindings[setting.key].disabled}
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
