import { LOCATION_PARTS } from '@shared/form-location';
import type { KeyboardEvent } from 'react';
import { Box, Divider, Stack, TextField, InputAdornment } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { ContentDialog, ContentDialogState, ContentDialogRowList, isFieldsValid, OptionPicker } from 'components';
import { SectionLabel, SettingToggleRow, TooltipButton } from 'components';
import { UNIT_OPTIONS, VALUE_OPTIONS } from 'components/FormEngine/duration';
import { FORM_TEXT_MAX_CHARS } from 'components/FormEngine/FormEngine.model';
import { LABEL_MAX_CHARS, HINT_MAX_CHARS, ERROR_MAX_CHARS, REGEX_MAX_CHARS } from './FormDesignerDialog.model';
import {
    NUMERIC_BOUNDS,
    NUMBER_LENGTH_BOUNDS,
    LABEL_HINT,
    OPTION_MAX_CHARS,
    FORM_FIELD_SETTINGS,
} from './FormFieldDialog.model';
import type { FormFieldSettingKey } from './FormFieldDialog.model';
import type { FormFieldDialogProps } from './FormFieldDialog.types';
import { useFormFieldDialogViewModel } from './FormFieldDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

interface OptionInputRowProps {
    index: number;
    value: string;
    actionEnabled: boolean;
    error?: boolean;
    helperText?: string;
    onChange: (index: number, value: string) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    onAction: (index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
}

function OptionInputRow({
    index,
    value,
    actionEnabled,
    error = false,
    helperText = '',
    onChange,
    onKeyDown,
    onAction,
    setInputRef,
}: OptionInputRowProps) {
    return (
        <TextField
            fullWidth
            error={error}
            helperText={helperText}
            label={`Option ${index + 1}`}
            placeholder="eg. Department A"
            value={value}
            inputRef={(el) => setInputRef(index, el)}
            onChange={(e) => onChange(index, e.target.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            slotProps={{
                htmlInput: { maxLength: OPTION_MAX_CHARS },
                input: {
                    endAdornment: (
                        <InputAdornment position="end" sx={{ mr: -0.6 }}>
                            <TooltipButton
                                label="Remove"
                                disabled={!actionEnabled}
                                aria-label="remove option"
                                color="error"
                                onClick={() => onAction(index)}
                                onMouseDown={(e) => e.preventDefault()}
                            >
                                <DeleteIcon fontSize="inherit" />
                            </TooltipButton>
                        </InputAdornment>
                    ),
                },
            }}
        />
    );
}

export default function FormFieldDialog({ isOpen, field, existingLabels, onSave, onCancel }: FormFieldDialogProps) {
    const {
        label,
        handleLabelChange,
        labelError,
        labelErrorMessage,
        initialRef,
        hint,
        setHint,
        min,
        setMin,
        max,
        setMax,
        minLength,
        setMinLength,
        maxLength,
        setMaxLength,
        required,
        setRequired,
        locationParts,
        setLocationPart,
        decimal,
        setDecimal,
        invalidMin,
        invalidMax,
        maxTextLengthExceeded,
        invalidDefault,
        invalidNumericSettings,
        regex,
        setRegex,
        errorMessage,
        setErrorMessage,
        textDefault,
        setTextDefault,
        numberDefault,
        setNumberDefault,
        optionsRowsApi,
        handleRemoveOption,
        optionsDefault,
        setOptionsDefault,
        durationUnit,
        handleDurationUnitChange,
        durationValue,
        setDurationValue,
        handleSave,
    } = useFormFieldDialogViewModel({ isOpen, field, existingLabels, onSave });

    if (!field) return null;

    const bindings: Record<FormFieldSettingKey, { checked: boolean; onChange: (checked: boolean) => void }> = {
        required: { checked: required, onChange: setRequired },
        decimal: { checked: decimal, onChange: setDecimal },
    };

    const numberInput = (
        value: string,
        onChange: (v: string) => void,
        fieldLabel: string,
        placeholder: string,
        { required = false, allowDecimals = false, invalid = false, message = '' } = {},
    ) => (
        <TextField
            fullWidth
            required={required}
            type={allowDecimals ? 'text' : 'number'}
            label={fieldLabel}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            error={invalid}
            helperText={invalid ? message || (allowDecimals ? 'Enter a number.' : 'Enter a whole number.') : undefined}
            slotProps={{ htmlInput: { inputMode: allowDecimals ? 'decimal' : 'numeric' } }}
            placeholder={placeholder}
            sx={{
                '& input[type=number]': { MozAppearance: 'textfield' },
                '& input[type=number]::-webkit-outer-spin-button': { WebkitAppearance: 'none', margin: 0 },
                '& input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', margin: 0 },
            }}
        />
    );

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Form designer settings"
            type="modify"
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <ContentDialogState
                valid={isFieldsValid([
                    label.trim().length > 0,
                    !existingLabels.includes(label.trim()),
                    !invalidNumericSettings,
                    field.type !== 'location' || Object.values(locationParts).some(Boolean),
                    ...(field.type === 'text' ? [min.trim() !== '', max.trim() !== ''] : []),
                    ...(field.type === 'number' ? [minLength, maxLength] : []),
                    ...(['text', 'number', 'photos', 'documents'].includes(field.type)
                        ? [!min.trim() || !max.trim() || Number(min) <= Number(max)]
                        : []),
                    ...(field.type === 'number'
                        ? [
                              Number.isInteger(minLength),
                              Number.isInteger(maxLength),
                              minLength === null || maxLength === null || minLength <= maxLength,
                          ]
                        : []),
                ])}
                current={{
                    label,
                    hint,
                    min,
                    max,
                    minLength,
                    maxLength,
                    required,
                    locationParts,
                    decimal,
                    regex,
                    errorMessage,
                    textDefault,
                    numberDefault,
                    options: optionsRowsApi.rows,
                    optionsDefault,
                    durationUnit,
                    durationValue,
                }}
                initialRef={initialRef}
            />
            <Stack sx={{ gap: { xs: 1.5, sm: 3 } }} divider={<Divider sx={{ mx: { xs: -1.5, sm: -3 } }} />}>
                <Stack spacing={APP_SPACING}>
                    <TextField
                        required
                        fullWidth
                        label="Label"
                        value={label}
                        onChange={(e) => handleLabelChange(e.target.value)}
                        error={labelError}
                        helperText={labelError ? labelErrorMessage : ''}
                        placeholder={LABEL_HINT[field.type]}
                        slotProps={{ htmlInput: { maxLength: LABEL_MAX_CHARS } }}
                    />

                    {(field.type === 'text' || field.type === 'number') && (
                        <TextField
                            fullWidth
                            label="Hint Message"
                            value={hint}
                            onChange={(e) => setHint(e.target.value)}
                            placeholder="eg. John Doe"
                            slotProps={{ htmlInput: { maxLength: HINT_MAX_CHARS } }}
                        />
                    )}

                    {field.type === 'number' && (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                            {numberInput(
                                minLength === null ? '' : String(minLength),
                                (value) => setMinLength(value === '' ? null : Number(value)),
                                NUMBER_LENGTH_BOUNDS.min.label,
                                NUMBER_LENGTH_BOUNDS.min.hint,
                                { required: true },
                            )}
                            {numberInput(
                                maxLength === null ? '' : String(maxLength),
                                (value) => setMaxLength(value === '' ? null : Number(value)),
                                NUMBER_LENGTH_BOUNDS.max.label,
                                NUMBER_LENGTH_BOUNDS.max.hint,
                                { required: true },
                            )}
                        </Stack>
                    )}

                    {(field.type === 'text' ||
                        field.type === 'number' ||
                        field.type === 'photos' ||
                        field.type === 'documents') && (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                            {numberInput(
                                min,
                                setMin,
                                NUMERIC_BOUNDS[field.type].min.label,
                                NUMERIC_BOUNDS[field.type].min.hint,
                                {
                                    required: field.type === 'text',
                                    allowDecimals: field.type === 'number' && decimal,
                                    invalid: invalidMin,
                                },
                            )}
                            {numberInput(
                                max,
                                setMax,
                                NUMERIC_BOUNDS[field.type].max.label,
                                NUMERIC_BOUNDS[field.type].max.hint,
                                {
                                    required: field.type === 'text',
                                    allowDecimals: field.type === 'number' && decimal,
                                    invalid: invalidMax,
                                    message: maxTextLengthExceeded
                                        ? `Enter ${FORM_TEXT_MAX_CHARS} or less.`
                                        : undefined,
                                },
                            )}
                        </Stack>
                    )}

                    {field.type === 'text' && (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                            <TextField
                                fullWidth
                                label="Regular Expression"
                                value={regex}
                                onChange={(e) => setRegex(e.target.value)}
                                placeholder="eg. ^[A-Za-z]+$"
                                slotProps={{ htmlInput: { maxLength: REGEX_MAX_CHARS } }}
                            />
                            <TextField
                                fullWidth
                                label="Error Message"
                                value={errorMessage}
                                onChange={(e) => setErrorMessage(e.target.value)}
                                placeholder="eg. Invalid name format."
                                slotProps={{ htmlInput: { maxLength: ERROR_MAX_CHARS } }}
                            />
                        </Stack>
                    )}

                    {field.type === 'text' && (
                        <TextField
                            fullWidth
                            label="Default Value"
                            value={textDefault}
                            onChange={(e) => setTextDefault(e.target.value)}
                            placeholder="eg. John Doe"
                            slotProps={{ htmlInput: { maxLength: FORM_TEXT_MAX_CHARS } }}
                        />
                    )}
                    {field.type === 'number' &&
                        numberInput(numberDefault, setNumberDefault, 'Default Value', 'eg. 3', {
                            allowDecimals: decimal,
                            invalid: invalidDefault,
                        })}

                    {field.type === 'options' && (
                        <ContentDialogRowList
                            rows={optionsRowsApi.rows}
                            scrollRef={optionsRowsApi.scrollRef}
                            innerRef={optionsRowsApi.innerRef}
                            renderRow={(option, index) => (
                                <OptionInputRow
                                    index={index}
                                    value={option}
                                    actionEnabled={optionsRowsApi.rows.length > 1}
                                    error={optionsRowsApi.rowErrors[index]}
                                    helperText={optionsRowsApi.rowErrors[index] ? 'Please enter an option.' : ''}
                                    onChange={(i, value) => optionsRowsApi.setRowAt(i, value)}
                                    onKeyDown={optionsRowsApi.handleRowKeyDown}
                                    onAction={handleRemoveOption}
                                    setInputRef={(i, el) => {
                                        optionsRowsApi.inputRefs.current[i] = el;
                                    }}
                                />
                            )}
                        />
                    )}
                    {field.type === 'options' && (
                        <OptionPicker
                            fullWidth
                            options={optionsRowsApi.rows
                                .map((o) => o.trim())
                                .filter((o) => o.length > 0)
                                .map((o) => ({ label: o, value: o }))}
                            value={optionsDefault || null}
                            onChange={(v) => setOptionsDefault(v ?? '')}
                            label="Default Option"
                        />
                    )}

                    {field.type === 'duration' && (
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                            <OptionPicker
                                fullWidth
                                options={UNIT_OPTIONS}
                                value={durationUnit}
                                onChange={handleDurationUnitChange}
                                label="Default Unit"
                            />
                            <OptionPicker<number>
                                fullWidth
                                options={VALUE_OPTIONS[durationUnit]}
                                value={durationValue}
                                onChange={setDurationValue}
                                label="Default Value"
                            />
                        </Stack>
                    )}
                </Stack>
                {field.type !== 'duration' && field.type !== 'serial' && (
                    <Box>
                        <SectionLabel>Settings</SectionLabel>
                        <Stack spacing={APP_SPACING}>
                            {field.type === 'location' &&
                                LOCATION_PARTS.map(({ key, label: partLabel }) => (
                                    <SettingToggleRow
                                        key={key}
                                        checked={!!locationParts[key]}
                                        onChange={(checked) => setLocationPart(key, checked)}
                                        label={partLabel}
                                        description={`Include ${partLabel.toLowerCase()} in the Timeline response`}
                                    />
                                ))}
                            {FORM_FIELD_SETTINGS.filter(
                                (setting) => setting.key !== 'decimal' || field.type === 'number',
                            ).map((setting) => (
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
                )}
            </Stack>
        </ContentDialog>
    );
}
