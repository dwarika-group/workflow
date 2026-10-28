import { useEffect, useRef, useState } from 'react';
import { useContentDialogRows } from 'components';
import type { DurationUnit } from 'components/FormEngine/duration';
import type { FormFieldSchema } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { MAX_OPTIONS } from './SchemaFieldDialog.model';
import type { SchemaFieldDialogProps } from './SchemaFieldDialog.types';

interface DirtySnapshot {
    label: string;
    hint: string;
    min: number | null;
    max: number | null;
    minLength: number | null;
    maxLength: number | null;
    required: boolean;
    regex: string;
    errorMessage: string;
    textDefault: string;
    numberDefault: number | null;
    options: (string | number)[];
    optionsDefault: string;
    durationUnit: DurationUnit;
    durationValue: number | null;
}

export function useSchemaFieldDialogViewModel({
    isOpen,
    field,
    existingLabels,
    onSave,
}: Pick<SchemaFieldDialogProps, 'isOpen' | 'field' | 'existingLabels' | 'onSave'>) {
    const [label, setLabel] = useState('');
    const [labelError, setLabelError] = useState(false);
    const [labelErrorMessage, setLabelErrorMessage] = useState('');
    const [hint, setHint] = useState('');
    const [min, setMin] = useState<number | null>(null);
    const [max, setMax] = useState<number | null>(null);
    const [minLength, setMinLength] = useState<number | null>(null);
    const [maxLength, setMaxLength] = useState<number | null>(null);
    const [required, setRequired] = useState(false);
    const [regex, setRegex] = useState('');
    const [errorMessage, setErrorMessage] = useState('');
    const [textDefault, setTextDefault] = useState('');
    const [numberDefault, setNumberDefault] = useState<number | null>(null);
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
        min: null,
        max: null,
        minLength: null,
        maxLength: null,
        required: false,
        regex: '',
        errorMessage: '',
        textDefault: '',
        numberDefault: null,
        options: [],
        optionsDefault: '',
        durationUnit: 'HOURS',
        durationValue: null,
    });

    useEffect(() => {
        if (!isOpen || !field) return;
        const nextHint = field.hint ?? '';
        const nextMin = field.min ?? (field.type === 'text' ? 1 : null);
        const nextMax = field.max ?? (field.type === 'text' ? 25 : null);
        const nextMinLength = field.minLength ?? (field.type === 'number' ? 1 : null);
        const nextMaxLength = field.maxLength ?? (field.type === 'number' ? 25 : null);
        const nextRequired = field.required === true;
        const nextRegex = field.regex ?? '';
        const nextErrorMessage = field.error ?? '';
        const nextTextDefault = field.type === 'text' && typeof field.default === 'string' ? field.default : '';
        const nextNumberDefault = field.type === 'number' && typeof field.default === 'number' ? field.default : null;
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
        if (!field) return;

        const patch: Partial<FormFieldSchema> = { label: trimmed, required };

        if (field.type === 'text') {
            patch.hint = hint.trim() || undefined;
            patch.min = min ?? undefined;
            patch.max = max ?? undefined;
            patch.regex = regex.trim() || undefined;
            patch.error = errorMessage.trim() || undefined;
            patch.default = textDefault.trim() || undefined;
        } else if (field.type === 'number') {
            patch.hint = hint.trim() || undefined;
            patch.min = min ?? undefined;
            patch.max = max ?? undefined;
            patch.minLength = minLength ?? undefined;
            patch.maxLength = maxLength ?? undefined;
            patch.default = numberDefault ?? undefined;
        } else if (field.type === 'options') {
            const cleaned = optionsRowsApi.rows.map((o) => o.trim()).filter((o) => o.length > 0);
            patch.options = cleaned.length > 0 ? cleaned : undefined;
            patch.default = cleaned.includes(optionsDefault) ? optionsDefault : undefined;
        } else if (field.type === 'photos' || field.type === 'documents') {
            patch.min = min ?? undefined;
            patch.max = max ?? undefined;
        } else if (field.type === 'duration') {
            patch.required = true;
            patch.default = durationValue !== null ? [durationUnit, durationValue] : undefined;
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
