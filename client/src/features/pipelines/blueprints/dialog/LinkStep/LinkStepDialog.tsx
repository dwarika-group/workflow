import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Box, Collapse, Divider, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { SectionLabel, SettingToggleRow, StepNumberAvatar, TooltipButton } from 'components';
import { OptionPicker, ContentDialog, ContentDialogState, ContentDialogRowList, isFieldsValid } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { LinkStepDialogProps, FormulaField } from './LinkStepDialog.types';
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

interface FormulaFieldRowProps {
    index: number;
    row: FormulaField;
    disabled?: boolean;
    canRemove: boolean;
    labelError: boolean;
    labelMessage: string | null;
    formulaError: boolean;
    formulaMessage: string | null;
    onChange: (index: number, patch: Partial<FormulaField>) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    onRemove: (index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
}

function FormulaFieldRow({
    index,
    row,
    disabled,
    canRemove,
    labelError,
    labelMessage,
    formulaError,
    formulaMessage,
    onChange,
    onKeyDown,
    onRemove,
    setInputRef,
}: FormulaFieldRowProps) {
    const formulaInputRef = useRef<HTMLInputElement | null>(null);
    const scrollLeftRef = useRef(0);

    return (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <TextField
                label={`Label ${index + 1}`}
                placeholder="eg. Pending"
                disabled={disabled}
                error={labelError}
                helperText={labelMessage ?? ''}
                sx={{ width: { xs: '100%', sm: 112 }, flexShrink: { sm: 0 } }}
                value={row.label}
                onChange={(e) => onChange(index, { label: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, index)}
                slotProps={{ htmlInput: { maxLength: FORMULA_LABEL_MAX_CHARS } }}
            />
            <TextField
                label={`Formula ${index + 1}`}
                placeholder='eg. HEAD("Qty") - STEP("Qty")'
                disabled={disabled}
                error={formulaError}
                fullWidth
                value={row.formula}
                inputRef={(el) => {
                    setInputRef(index, el);
                    formulaInputRef.current = el;
                }}
                onChange={(e) => onChange(index, { formula: e.target.value })}
                onKeyDown={(e) => onKeyDown(e, index)}
                onBlur={() => {
                    const input = formulaInputRef.current;
                    const scrollLeft = scrollLeftRef.current;
                    if (input) requestAnimationFrame(() => (input.scrollLeft = scrollLeft));
                }}
                helperText={formulaMessage ?? ''}
                slotProps={{
                    htmlInput: {
                        maxLength: FORMULA_MAX_CHARS,
                        onScroll: (e: React.UIEvent<HTMLInputElement>) => {
                            scrollLeftRef.current = e.currentTarget.scrollLeft;
                        },
                    },
                    input: {
                        endAdornment: !disabled && (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton
                                    label="Remove"
                                    disabled={!canRemove}
                                    color="error"
                                    onClick={() => onRemove(index)}
                                    onMouseDown={(e) => e.preventDefault()}
                                >
                                    <DeleteIcon fontSize="inherit" />
                                </TooltipButton>
                            </InputAdornment>
                        ),
                    },
                }}
            />
        </Stack>
    );
}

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
                                <FormulaFieldRow
                                    index={index}
                                    row={row}
                                    disabled={isView}
                                    canRemove={formulaRowsApi.rows.length > 1}
                                    labelError={labelErrors[index] ?? false}
                                    labelMessage={labelMessages[index] ?? null}
                                    formulaError={formulaErrors[index] ?? false}
                                    formulaMessage={formulaMessages[index] ?? null}
                                    onChange={(i, patch) => formulaRowsApi.updateRow(i, patch)}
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
