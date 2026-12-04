import { Box, Collapse, Divider, Stack, TextField, Typography } from '@mui/material';
import { SectionLabel, SettingToggleRow, StepNumberAvatar } from 'components';
import { OptionPicker, ContentDialog, ContentDialogState, ContentDialogRowList, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { LinkStepDialogProps } from './LinkStepDialog.types';
import {
    NAME_MIN_CHARS,
    NAME_MAX_CHARS,
    FORMULA_LABEL_MAX_CHARS,
    FORMULA_MAX_CHARS,
    LINK_STEP_SETTINGS,
    STEP_COLOR_PICKER_OPTIONS,
    toPickerColor,
    fromPickerColor,
} from './LinkStepDialog.model';
import type { LinkStepSettingKey } from './LinkStepDialog.model';
import { useLinkStepDialogViewModel } from './LinkStepDialog.viewmodel';
import { APP_SPACING } from 'config/theme';
import LabeledTextRow from 'features/pipelines/shared/dialog/LabeledTextRow';

export default function LinkStepDialog(props: LinkStepDialogProps) {
    const { isOpen, blueprintOptions, stepNumber, formType = 'create', forceEnable = false, onCancel } = props;
    const {
        isView,
        name,
        setName,
        color,
        setColor,
        linkBlueprintId,
        setLinkBlueprintId,
        setting_async_mode,
        setSettingAsyncMode,
        setting_independent_form,
        setSettingIndependentForm,
        setting_forward_uploads,
        setSettingForwardUploads,
        settingCustomColumns,
        setSettingCustomColumns,
        nameError,
        setNameError,
        linkBlueprintIdError,
        setLinkBlueprintIdError,
        nameServerError,
        setNameServerError,
        linkBlueprintIdServerError,
        setLinkBlueprintIdServerError,
        formulaRowsApi,
        labelErrors,
        labelMessages,
        formulaErrors,
        formulaMessages,
        hasInvalidFormulaRow,
        dirtySnapshot,
        initialRef,
        handleSave,
    } = useLinkStepDialogViewModel(props);

    const bindings: Record<LinkStepSettingKey, { checked: boolean; onChange: (checked: boolean) => void }> = {
        async: { checked: setting_async_mode, onChange: setSettingAsyncMode },
        independentForm: { checked: setting_independent_form, onChange: setSettingIndependentForm },
        forwardUploads: { checked: setting_forward_uploads, onChange: setSettingForwardUploads },
        customColumns: { checked: settingCustomColumns, onChange: setSettingCustomColumns },
    };

    const renderColorOption = (option: { label: string; value: string }) => (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <StepNumberAvatar number={stepNumber} color={option.value || null} />
            <Typography variant="body2">{option.label}</Typography>
        </Stack>
    );

    return (
        <ContentDialog
            isOpen={isOpen}
            title={`${isView ? 'Preview' : formType === 'modify' ? 'Modify' : 'Add'} link step`}
            type={formType}
            skipDirtyCheck={forceEnable}
            onCancel={onCancel}
            onConfirm={isView ? undefined : handleSave}
        >
            {!isView && (
                <ContentDialogState
                    valid={isFieldsValid([
                        name.trim().length >= NAME_MIN_CHARS && name.trim().length <= NAME_MAX_CHARS,
                        !!linkBlueprintId,
                        !hasInvalidFormulaRow,
                    ])}
                    current={dirtySnapshot}
                    initialRef={initialRef}
                />
            )}
            <Stack sx={{ gap: { xs: 1.5, sm: 3 } }} divider={<Divider sx={{ mx: { xs: -1.5, sm: -3 } }} />}>
                <Stack spacing={APP_SPACING}>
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
                            placeholder="eg. Send to team"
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
                    <OptionPicker
                        fullWidth
                        options={blueprintOptions}
                        value={linkBlueprintId || null}
                        onChange={(v) => {
                            setLinkBlueprintId(v);
                            if (linkBlueprintIdError) setLinkBlueprintIdError(false);
                            if (linkBlueprintIdServerError) setLinkBlueprintIdServerError(undefined);
                        }}
                        label="Blueprint"
                        required={!isView}
                        disabled={isView}
                        {...fieldErrorProps(
                            { link_blueprint_id: linkBlueprintIdServerError },
                            'link_blueprint_id',
                            linkBlueprintIdError,
                            'Please select a blueprint.',
                        )}
                    />
                    <Collapse in={settingCustomColumns} unmountOnExit>
                        <ContentDialogRowList
                            rows={formulaRowsApi.rows}
                            scrollRef={formulaRowsApi.scrollRef}
                            innerRef={formulaRowsApi.innerRef}
                            emptyText="No formula fields"
                            renderRow={(row, index) => (
                                <LabeledTextRow
                                    index={index}
                                    label={row.label}
                                    value={row.formula}
                                    labelPlaceholder="eg. Pending"
                                    valueLabel="Formula"
                                    valuePlaceholder='eg. HEAD("Qty") - STEP("Qty")'
                                    labelMaxLength={FORMULA_LABEL_MAX_CHARS}
                                    valueMaxLength={FORMULA_MAX_CHARS}
                                    disabled={isView}
                                    canRemove={formulaRowsApi.rows.length > 1}
                                    labelError={labelErrors[index] ?? false}
                                    labelMessage={labelMessages[index] ?? null}
                                    valueError={formulaErrors[index] ?? false}
                                    valueMessage={formulaMessages[index] ?? null}
                                    onLabelChange={(label) => formulaRowsApi.updateRow(index, { label })}
                                    onValueChange={(formula) => formulaRowsApi.updateRow(index, { formula })}
                                    onKeyDown={formulaRowsApi.handleRowKeyDown}
                                    onRemove={formulaRowsApi.removeRow}
                                    setInputRef={(i, el) => {
                                        formulaRowsApi.inputRefs.current[i] = el;
                                    }}
                                />
                            )}
                        />
                    </Collapse>
                </Stack>
                <Box>
                    <SectionLabel>Settings</SectionLabel>
                    <Stack spacing={APP_SPACING}>
                        {LINK_STEP_SETTINGS.map((setting) => (
                            <SettingToggleRow
                                key={setting.key}
                                checked={bindings[setting.key].checked}
                                onChange={bindings[setting.key].onChange}
                                disabled={
                                    isView ||
                                    (setting.key === 'async' && setting_independent_form) ||
                                    (setting.key === 'forwardUploads' && setting_independent_form) ||
                                    (setting.key === 'customColumns' && !setting_independent_form)
                                }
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
