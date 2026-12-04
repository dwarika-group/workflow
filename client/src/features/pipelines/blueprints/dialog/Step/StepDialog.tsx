import { Box, Collapse, Divider, Stack, TextField, Typography } from '@mui/material';
import { SectionLabel, SettingToggleRow, StepNumberAvatar, stepNameSx } from 'components';
import {
    OptionPicker,
    EmployeePicker,
    ContentDialog,
    ContentDialogState,
    ContentDialogRowList,
    isFieldsValid,
} from 'components';
import type { Employee } from 'providers/EmployeeProvider';
import type { PipelineFileUpload, PipelineStepAction } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { StepDialogProps } from './StepDialog.types';
import {
    NAME_MIN_CHARS,
    NAME_MAX_CHARS,
    UNIT_OPTIONS,
    VALUE_OPTIONS,
    STEP_ACTION_OPTIONS,
    FILE_REQUIRED_OPTIONS,
    STEP_SETTINGS,
    UTILITY_MODE_SETTINGS,
    MAX_DOERS,
    STEP_COLOR_PICKER_OPTIONS,
    toPickerColor,
    fromPickerColor,
} from './StepDialog.model';
import type { StepSettingKey } from './StepDialog.model';
import { useStepDialogViewModel } from './StepDialog.viewmodel';
import { APP_SPACING } from 'config/theme';
import LabeledTextRow from 'features/pipelines/shared/dialog/LabeledTextRow';
import { STEP_FORM_LABEL_MAX_CHARS, STEP_FORM_URL_MAX_CHARS } from 'features/pipelines/shared/utility/stepFormLinks';
import { parseStepFormTarget } from 'features/chainlists/shared/utility/formTarget';

export default function StepDialog(props: StepDialogProps) {
    const { isOpen, isFirstStep = false, stepNumber, formType = 'create', forceEnable = false, onCancel } = props;
    const {
        isView,
        doers,
        setDoers,
        viewDoerNames,
        name,
        setName,
        color,
        setColor,
        durationUnit,
        handleDurationUnitChange,
        durationValue,
        setDurationValue,
        setting_async_mode,
        setSettingAsyncMode,
        setting_additional_duration,
        setSettingAdditionalDuration,
        setting_utility_mode,
        handleUtilityModeChange,
        hasUtilityOutput,
        setting_inherit_time,
        handleInheritTimeChange,
        setting_examine_timetable,
        setSettingExamineTimetable,
        setting_notify_doers,
        setSettingNotifyDoers,
        setting_choose_doer,
        handleChooseDoerChange,
        setting_file_upload,
        setSettingFileUpload,
        handleFileUploadTypeChange,
        setting_remarks,
        setSettingRemarks,
        formSubmitEnabled,
        handleFormSubmitChange,
        formRows,
        formLinksValid,
        setting_record_location,
        setSettingRecordLocation,
        setting_yes_action,
        setSettingYesAction,
        setting_yes_jump_step_id,
        setSettingYesJumpStepId,
        setting_no_action,
        setSettingNoAction,
        setting_no_jump_step_id,
        setSettingNoJumpStepId,
        setting_skip_action,
        setSettingSkipAction,
        setting_skip_jump_step_id,
        setSettingSkipJumpStepId,
        jumpStepOptions,
        canJump,
        viewYesStepName,
        viewNoStepName,
        viewSkipStepName,
        nameError,
        setNameError,
        durationError,
        setDurationError,
        doersError,
        setDoersError,
        nameServerError,
        setNameServerError,
        dirtySnapshot,
        initialRef,
        handleSave,
    } = useStepDialogViewModel(props);

    const hiddenFileTypePicker = (
        <Box sx={{ width: 112, flexShrink: 0, visibility: 'hidden' }} aria-hidden>
            <OptionPicker<PipelineFileUpload>
                options={FILE_REQUIRED_OPTIONS}
                value="OPTIONAL"
                onChange={() => {}}
                label="Type"
            />
        </Box>
    );

    const renderColorOption = (option: { label: string; value: string }) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <StepNumberAvatar number={stepNumber} color={option.value || null} />
            <Typography variant="body2">{option.label}</Typography>
        </Stack>
    );

    const renderJumpStepOption = (option: { label: string; value: string }) => {
        const step = jumpStepOptions.find((s) => s.id === option.value);
        if (!step) return <Typography variant="body2">{option.label}</Typography>;
        return (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%' }}>
                <StepNumberAvatar number={step.position + 1} color={step.color} />
                <Typography variant="caption" component="p" sx={stepNameSx}>
                    {step.name}
                </Typography>
            </Box>
        );
    };

    const bindings: Record<StepSettingKey, { checked: boolean; onChange: (checked: boolean) => void }> = {
        utilityMode: { checked: setting_utility_mode, onChange: handleUtilityModeChange },
        async: { checked: setting_async_mode, onChange: setSettingAsyncMode },
        additionalDuration: { checked: setting_additional_duration, onChange: setSettingAdditionalDuration },
        inheritTime: { checked: setting_inherit_time, onChange: handleInheritTimeChange },
        examineTimetable: { checked: setting_examine_timetable, onChange: setSettingExamineTimetable },
        notifyDoers: { checked: setting_notify_doers, onChange: setSettingNotifyDoers },
        chooseDoer: { checked: setting_choose_doer, onChange: handleChooseDoerChange },
        remarks: { checked: setting_remarks, onChange: setSettingRemarks },
        formSubmit: { checked: formSubmitEnabled, onChange: handleFormSubmitChange },
        recordLocation: { checked: setting_record_location, onChange: setSettingRecordLocation },
        fileUpload: { checked: setting_file_upload !== 'DISABLED', onChange: setSettingFileUpload },
    };

    const isActionUnavailable = (option: { value: PipelineStepAction }) =>
        (option.value === 'CONTINUE_JUMP' && !canJump) || (option.value === 'PREVIOUS_PURGE' && isFirstStep);

    const settingsRows = STEP_SETTINGS.filter(
        (setting) => !('hideOnFirstStep' in setting && setting.hideOnFirstStep && isFirstStep),
    ).map((setting) => ({
        key: setting.key,
        label: setting.name,
        description: setting.description,
        ...bindings[setting.key],
        visible: !setting_utility_mode || UTILITY_MODE_SETTINGS.includes(setting.key),
        disabled: isView || (setting.key === 'async' && setting_utility_mode),
        trailing:
            setting.key === 'fileUpload' ? (
                <OptionPicker<PipelineFileUpload>
                    sx={{ width: 112, flexShrink: 0 }}
                    disabled={isView || setting_utility_mode || setting_file_upload === 'DISABLED'}
                    options={
                        setting_file_upload !== 'DISABLED' && !setting_utility_mode
                            ? FILE_REQUIRED_OPTIONS
                            : FILE_REQUIRED_OPTIONS.slice(0, 1)
                    }
                    value={setting_file_upload !== 'DISABLED' ? setting_file_upload : 'OPTIONAL'}
                    onChange={handleFileUploadTypeChange}
                    label="Type"
                    required={!isView && setting_file_upload !== 'DISABLED'}
                />
            ) : (
                hiddenFileTypePicker
            ),
    }));

    return (
        <ContentDialog
            isOpen={isOpen}
            title={`${isView ? 'Preview' : formType === 'modify' ? 'Modify' : 'Add'} step`}
            type={formType}
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={isView ? undefined : handleSave}
        >
            {!isView && (
                <ContentDialogState
                    valid={isFieldsValid([
                        name.trim().length >= NAME_MIN_CHARS && name.trim().length <= NAME_MAX_CHARS,
                        setting_utility_mode || durationValue !== null,
                        hasUtilityOutput,
                        formLinksValid,
                        doers.length > 0,
                        setting_yes_action !== 'CONTINUE_JUMP' || !!setting_yes_jump_step_id,
                        setting_no_action !== 'CONTINUE_JUMP' || !!setting_no_jump_step_id,
                        !setting_choose_doer || setting_skip_action !== 'CONTINUE_JUMP' || !!setting_skip_jump_step_id,
                    ])}
                    current={dirtySnapshot}
                    initialRef={initialRef}
                />
            )}
            <Stack sx={{ gap: { xs: 1.5, sm: 3 } }} divider={<Divider sx={{ mx: { xs: -1.5, sm: -3 } }} />}>
                <Stack spacing={APP_SPACING}>
                    <EmployeePicker
                        pickerMode="multiple"
                        displayMode={isView ? 'preview' : formType}
                        names={isView ? viewDoerNames : undefined}
                        required={!isView}
                        maxSelected={MAX_DOERS}
                        value={doers}
                        onChange={(v: Employee[]) => {
                            setDoers(v);
                            if (doersError) setDoersError(false);
                        }}
                        label="Doers"
                        error={doersError}
                        helperText={
                            doersError
                                ? doers.length === 0
                                    ? 'Please select at least one doer.'
                                    : `A step can have at most ${MAX_DOERS} doers.`
                                : ''
                        }
                    />
                    <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={APP_SPACING}
                        sx={{ alignItems: 'flex-start' }}
                    >
                        <OptionPicker
                            sx={{ width: { xs: '100%', sm: 112 }, flexShrink: { sm: 0 } }}
                            options={STEP_COLOR_PICKER_OPTIONS}
                            value={toPickerColor(color)}
                            disabled={isView}
                            onChange={(v) => setColor(fromPickerColor(v))}
                            label="Color"
                            renderOption={renderColorOption}
                        />
                        <TextField
                            required={!isView}
                            label="Step Name"
                            placeholder="eg. Check validity"
                            fullWidth
                            value={name}
                            disabled={isView}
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
                            sx={{ flex: 1 }}
                        />
                    </Stack>
                    <Collapse in={!setting_utility_mode} unmountOnExit>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                            <OptionPicker
                                fullWidth
                                options={UNIT_OPTIONS}
                                value={durationUnit}
                                onChange={handleDurationUnitChange}
                                label="Unit"
                                required={!isView}
                                disabled={isView}
                            />
                            <OptionPicker<number>
                                fullWidth
                                options={VALUE_OPTIONS[durationUnit]}
                                value={durationValue}
                                onChange={(v) => {
                                    setDurationValue(v);
                                    if (durationError) setDurationError(false);
                                }}
                                label="Duration"
                                required={!isView}
                                disabled={isView}
                                error={durationError}
                                helperText={durationError ? 'Please select a duration.' : ''}
                            />
                        </Stack>
                    </Collapse>
                    <Collapse in={!setting_async_mode} unmountOnExit>
                        <Stack spacing={APP_SPACING}>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                                <OptionPicker
                                    fullWidth
                                    options={STEP_ACTION_OPTIONS}
                                    getOptionDisabled={isActionUnavailable}
                                    value={setting_yes_action}
                                    onChange={setSettingYesAction}
                                    label="Yes Action"
                                    required={!isView}
                                    disabled={isView}
                                />
                                <OptionPicker
                                    fullWidth
                                    options={
                                        isView
                                            ? viewYesStepName
                                                ? [{ value: 'yes', label: viewYesStepName }]
                                                : []
                                            : jumpStepOptions.map((s) => ({ value: s.id, label: s.name }))
                                    }
                                    value={isView ? (viewYesStepName ? 'yes' : null) : setting_yes_jump_step_id}
                                    onChange={setSettingYesJumpStepId}
                                    label="Yes Step"
                                    required={!isView && setting_yes_action === 'CONTINUE_JUMP'}
                                    disabled={isView || setting_yes_action !== 'CONTINUE_JUMP'}
                                    renderOption={renderJumpStepOption}
                                />
                            </Stack>
                            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                                <OptionPicker
                                    fullWidth
                                    options={STEP_ACTION_OPTIONS}
                                    getOptionDisabled={isActionUnavailable}
                                    value={setting_no_action}
                                    onChange={setSettingNoAction}
                                    label="No Action"
                                    required={!isView}
                                    disabled={isView}
                                />
                                <OptionPicker
                                    fullWidth
                                    options={
                                        isView
                                            ? viewNoStepName
                                                ? [{ value: 'no', label: viewNoStepName }]
                                                : []
                                            : jumpStepOptions.map((s) => ({ value: s.id, label: s.name }))
                                    }
                                    value={isView ? (viewNoStepName ? 'no' : null) : setting_no_jump_step_id}
                                    onChange={setSettingNoJumpStepId}
                                    label="No Step"
                                    required={!isView && setting_no_action === 'CONTINUE_JUMP'}
                                    disabled={isView || setting_no_action !== 'CONTINUE_JUMP'}
                                    renderOption={renderJumpStepOption}
                                />
                            </Stack>
                            <Collapse in={setting_choose_doer} unmountOnExit>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                                    <OptionPicker
                                        fullWidth
                                        options={STEP_ACTION_OPTIONS}
                                        getOptionDisabled={isActionUnavailable}
                                        value={setting_skip_action}
                                        onChange={setSettingSkipAction}
                                        label="Skip Action"
                                        required={!isView}
                                        disabled={isView}
                                    />
                                    <OptionPicker
                                        fullWidth
                                        options={
                                            isView
                                                ? viewSkipStepName
                                                    ? [{ value: 'skip', label: viewSkipStepName }]
                                                    : []
                                                : jumpStepOptions.map((s) => ({ value: s.id, label: s.name }))
                                        }
                                        value={isView ? (viewSkipStepName ? 'skip' : null) : setting_skip_jump_step_id}
                                        onChange={setSettingSkipJumpStepId}
                                        label="Skip Step"
                                        required={!isView && setting_skip_action === 'CONTINUE_JUMP'}
                                        disabled={isView || setting_skip_action !== 'CONTINUE_JUMP'}
                                        renderOption={renderJumpStepOption}
                                    />
                                </Stack>
                            </Collapse>
                        </Stack>
                    </Collapse>
                </Stack>
                <Box>
                    <SectionLabel>Settings</SectionLabel>
                    <Stack spacing={APP_SPACING}>
                        {settingsRows.map((row) => (
                            <Collapse key={row.key} in={row.visible} unmountOnExit>
                                <SettingToggleRow
                                    checked={row.checked}
                                    onChange={row.onChange}
                                    disabled={row.disabled}
                                    label={row.label}
                                    description={row.description}
                                    trailing={row.trailing}
                                />
                                {row.key === 'formSubmit' && (
                                    <Collapse in={formSubmitEnabled} unmountOnExit>
                                        <ContentDialogRowList
                                            rows={formRows.rows}
                                            scrollRef={formRows.scrollRef}
                                            innerRef={formRows.innerRef}
                                            emptyText="No form links"
                                            renderRow={(link, index) => {
                                                const label = link.label.trim();
                                                const entered = formRows.rowErrors[index];
                                                const labelMessage =
                                                    !label && entered
                                                        ? 'Enter a label.'
                                                        : label &&
                                                            formRows.rows.some(
                                                                (other, otherIndex) =>
                                                                    otherIndex !== index &&
                                                                    other.label.trim() === label,
                                                            )
                                                          ? 'Form labels must be unique.'
                                                          : null;
                                                const valueMessage =
                                                    (link.form.trim() || entered) &&
                                                    !parseStepFormTarget(link.form.trim())
                                                        ? 'Enter a form link from this app.'
                                                        : null;
                                                return (
                                                    <LabeledTextRow
                                                        index={index}
                                                        label={link.label}
                                                        value={link.form}
                                                        labelPlaceholder="eg. Feedback"
                                                        valueLabel="Form"
                                                        valuePlaceholder="Paste a form link"
                                                        labelMaxLength={STEP_FORM_LABEL_MAX_CHARS}
                                                        valueMaxLength={STEP_FORM_URL_MAX_CHARS}
                                                        disabled={isView}
                                                        canRemove={formRows.rows.length > 1}
                                                        labelError={!!labelMessage}
                                                        labelMessage={labelMessage}
                                                        valueError={!!valueMessage}
                                                        valueMessage={valueMessage}
                                                        onLabelChange={(label) => formRows.updateRow(index, { label })}
                                                        onValueChange={(form) => formRows.updateRow(index, { form })}
                                                        onKeyDown={formRows.handleRowKeyDown}
                                                        onRemove={formRows.removeRow}
                                                        setInputRef={(i, el) => {
                                                            formRows.inputRefs.current[i] = el;
                                                        }}
                                                    />
                                                );
                                            }}
                                        />
                                    </Collapse>
                                )}
                            </Collapse>
                        ))}
                    </Stack>
                </Box>
            </Stack>
        </ContentDialog>
    );
}
