import { DEFAULT_LOCATION_PARTS, type LocationPart, type LocationParts } from '@shared/form-location';
import { useEffect, useRef, useState } from 'react';
import { useContentDialogRows } from 'components';
import { FORM_TEXT_MAX_CHARS, formatDecimalNumber } from 'components/FormEngine/FormEngine.model';
import type { DurationUnit } from 'components/FormEngine/duration';
import type { FormFieldConfig } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { isOptionalNumericSettingValid, MAX_OPTIONS, parseOptionalNumericSetting } from './FormFieldDialog.model';
import type { FormFieldDialogProps } from './FormFieldDialog.types';

interface DirtySnapshot {
    label: string;
    hint: string;
    min: string;
    max: string;
    minLength: number | null;
    maxLength: number | null;
    required: boolean;
    locationParts: LocationParts;
    decimal: boolean;
    regex: string;
    errorMessage: string;
    textDefault: string;
    numberDefault: string;
    options: (string | number)[];
    optionsDefault: string;
    durationUnit: DurationUnit;
    durationValue: number | null;
}

export function useFormFieldDialogViewModel({
    isOpen,
    field,
    existingLabels,
    onSave,
}: Pick<FormFieldDialogProps, 'isOpen' | 'field' | 'existingLabels' | 'onSave'>) {
    const [label, setLabel] = useState('');
    const [labelError, setLabelError] = useState(false);
    const [labelErrorMessage, setLabelErrorMessage] = useState('');
    const [hint, setHint] = useState('');
    const [min, setMin] = useState('');
    const [max, setMax] = useState('');
    const [minLength, setMinLength] = useState<number | null>(null);
    const [maxLength, setMaxLength] = useState<number | null>(null);
    const [required, setRequired] = useState(false);
    const [locationParts, setLocationParts] = useState<LocationParts>(DEFAULT_LOCATION_PARTS);
    const [decimal, setDecimal] = useState(false);
    const [regex, setRegex] = useState('');
    const [errorMessage, setErrorMessage] = useState('');
    const [textDefault, setTextDefault] = useState('');
    const [numberDefault, setNumberDefault] = useState('');
    const optionsCountRef = useRef(0);
    const optionsRowsApi = useContentDialogRows<string>({
        createRow: () => '',
        initial: [''],
        isRowValid: (option) => option.trim().length > 0,
        canAddOnEnter: optionsCountRef.current < MAX_OPTIONS,
    });
    optionsCountRef.current = optionsRowsApi.rows.length;
    const [optionsDefault, setOptionsDefault] = useState('');
    const [durationUnit, setDurationUnit] = useState<DurationUnit>('HOURS');
    const [durationValue, setDurationValue] = useState<number | null>(null);
    const initialRef = useRef<DirtySnapshot>({
        label: '',
        hint: '',
        min: '',
        max: '',
        minLength: null,
        maxLength: null,
        required: false,
        locationParts: DEFAULT_LOCATION_PARTS,
        decimal: false,
        regex: '',
        errorMessage: '',
        textDefault: '',
        numberDefault: '',
        options: [],
        optionsDefault: '',
        durationUnit: 'HOURS',
        durationValue: null,
    });

    useEffect(() => {
        if (!isOpen || !field) return;
        const nextHint = field.hint ?? '';
        const nextDecimal = field.type === 'number' && field.decimal === true;
        const format = nextDecimal ? formatDecimalNumber : String;
        const nextMin = field.min === undefined ? (field.type === 'text' ? '1' : '') : format(field.min);
        const nextMax =
            field.max === undefined ? (field.type === 'text' ? String(FORM_TEXT_MAX_CHARS) : '') : format(field.max);
        const nextMinLength = field.minLength ?? (field.type === 'number' ? 1 : null);
        const nextMaxLength = field.maxLength ?? (field.type === 'number' ? 25 : null);
        const nextRequired = field.required === true;
        const nextRegex = field.regex ?? '';
        const nextErrorMessage = field.error ?? '';
        const nextTextDefault = field.type === 'text' && typeof field.default === 'string' ? field.default : '';
        const nextNumberDefault =
            field.type === 'number' && typeof field.default === 'number' ? format(field.default) : '';
        const nextOptions = field.options && field.options.length > 0 ? field.options.map(String) : [''];
        const nextOptionsDefault = field.type === 'options' && field.default !== undefined ? String(field.default) : '';
        const [nextDurationUnit, nextDurationValue]: [DurationUnit, number | null] =
            field.type === 'duration' && Array.isArray(field.default)
                ? [field.default[0] as DurationUnit, Number(field.default[1])]
                : ['HOURS', null];

        setLabel(field.label);
        setLabelError(false);
        setLabelErrorMessage('');
        setHint(nextHint);
        setMin(nextMin);
        setMax(nextMax);
        setMinLength(nextMinLength);
        setMaxLength(nextMaxLength);
        setRequired(nextRequired);
        setLocationParts(field.location_parts ?? DEFAULT_LOCATION_PARTS);
        setDecimal(nextDecimal);
        setRegex(nextRegex);
        setErrorMessage(nextErrorMessage);
        setTextDefault(nextTextDefault);
        setNumberDefault(nextNumberDefault);
        optionsRowsApi.setRows(nextOptions);
        optionsRowsApi.setRowErrors(nextOptions.map(() => false));
        setOptionsDefault(nextOptionsDefault);
        setDurationUnit(nextDurationUnit);
        setDurationValue(nextDurationValue);
        initialRef.current = {
            label: field.label,
            hint: nextHint,
            min: nextMin,
            max: nextMax,
            minLength: nextMinLength,
            maxLength: nextMaxLength,
            required: nextRequired,
            locationParts: field.location_parts ?? DEFAULT_LOCATION_PARTS,
            decimal: nextDecimal,
            regex: nextRegex,
            errorMessage: nextErrorMessage,
            textDefault: nextTextDefault,
            numberDefault: nextNumberDefault,
            options: nextOptions,
            optionsDefault: nextOptionsDefault,
            durationUnit: nextDurationUnit,
            durationValue: nextDurationValue,
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, field]);

    const handleLabelChange = (value: string) => {
        setLabel(value);
        const trimmed = value.trim();
        if (trimmed.length > 0 && existingLabels.includes(trimmed)) {
            setLabelError(true);
            setLabelErrorMessage('A field with this label already exists.');
        } else {
            setLabelError(false);
            setLabelErrorMessage('');
        }
    };

    const handleRemoveOption = (index: number) => {
        const removed = optionsRowsApi.rows[index];
        if (optionsDefault === removed) setOptionsDefault('');
        optionsRowsApi.removeRow(index);
    };

    const handleDurationUnitChange = (unit: DurationUnit) => {
        setDurationUnit(unit);
        setDurationValue(null);
    };

    const allowDecimals = field?.type === 'number' && decimal;
    const invalidMin = !isOptionalNumericSettingValid(min, allowDecimals);
    const maxTextLengthExceeded = field?.type === 'text' && Number(max) > FORM_TEXT_MAX_CHARS;
    const invalidMax = maxTextLengthExceeded || !isOptionalNumericSettingValid(max, allowDecimals);
    const invalidDefault = !isOptionalNumericSettingValid(numberDefault, allowDecimals);
    const invalidNumericSettings = invalidMin || invalidMax || invalidDefault;

    const handleSave = () => {
        const trimmed = label.trim();
        if (trimmed.length === 0) {
            setLabelError(true);
            setLabelErrorMessage('Label is required.');
            return;
        }
        if (existingLabels.includes(trimmed)) {
            setLabelError(true);
            setLabelErrorMessage('A field with this label already exists.');
            return;
        }
        if (!field || invalidNumericSettings) return;

        const patch: Partial<FormFieldConfig> = { label: trimmed, required };

        if (field.type === 'text') {
            patch.hint = hint.trim() || undefined;
            patch.min = parseOptionalNumericSetting(min);
            patch.max = parseOptionalNumericSetting(max);
            patch.regex = regex.trim() || undefined;
            patch.error = errorMessage.trim() || undefined;
            patch.default = textDefault.trim() || undefined;
        } else if (field.type === 'number') {
            patch.decimal = decimal || undefined;
            patch.hint = hint.trim() || undefined;
            patch.min = parseOptionalNumericSetting(min);
            patch.max = parseOptionalNumericSetting(max);
            patch.minLength = minLength ?? undefined;
            patch.maxLength = maxLength ?? undefined;
            patch.default = parseOptionalNumericSetting(numberDefault);
        } else if (field.type === 'options') {
            const cleaned = optionsRowsApi.rows.map((o) => o.trim()).filter((o) => o.length > 0);
            patch.options = cleaned.length > 0 ? cleaned : undefined;
            patch.default = cleaned.includes(optionsDefault) ? optionsDefault : undefined;
        } else if (field.type === 'photos' || field.type === 'documents') {
            patch.min = parseOptionalNumericSetting(min);
            patch.max = parseOptionalNumericSetting(max);
        } else if (field.type === 'duration') {
            patch.required = true;
            patch.default = durationValue !== null ? [durationUnit, durationValue] : undefined;
        } else if (field.type === 'location') {
            if (!Object.values(locationParts).some(Boolean)) return;
            patch.location_parts = locationParts;
        } else if (field.type === 'serial') {
            patch.required = true;
        }

        onSave(patch);
    };

    return {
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
        setLocationPart: (part: LocationPart, checked: boolean) =>
            setLocationParts((prev) => ({ ...prev, [part]: checked })),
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
    };
}
