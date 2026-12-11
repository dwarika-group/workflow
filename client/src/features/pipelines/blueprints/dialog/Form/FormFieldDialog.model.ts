import { FORM_OPTIONS_MAX } from '@shared/form-location';
import { isDecimalNumber } from 'components/FormEngine/FormEngine.model';
import type { SettingDef } from 'components';

interface NumericBound {
    label: string;
    hint: string;
}

export const NUMERIC_BOUNDS: Record<
    'text' | 'number' | 'photos' | 'documents',
    { min: NumericBound; max: NumericBound }
> = {
    text: {
        min: { label: 'Min Length', hint: 'eg. 1' },
        max: { label: 'Max Length', hint: 'eg. 20' },
    },
    number: {
        min: { label: 'Min Value', hint: 'eg. 1' },
        max: { label: 'Max Value', hint: 'eg. 1000' },
    },
    photos: {
        min: { label: 'Min Files', hint: 'eg. 1' },
        max: { label: 'Max Files', hint: 'eg. 5' },
    },
    documents: {
        min: { label: 'Min Files', hint: 'eg. 1' },
        max: { label: 'Max Files', hint: 'eg. 5' },
    },
};

export const NUMBER_LENGTH_BOUNDS: { min: NumericBound; max: NumericBound } = {
    min: { label: 'Min Length', hint: 'eg. 1' },
    max: { label: 'Max Length', hint: 'eg. 20' },
};

export const LABEL_HINT: Record<
    'text' | 'number' | 'options' | 'photos' | 'documents' | 'duration' | 'serial' | 'location',
    string
> = {
    text: 'eg. Name',
    number: 'eg. Quantity',
    options: 'eg. Department',
    location: 'eg. Site Location',
    photos: 'eg. Receipt Photo',
    documents: 'eg. ID Proof',
    duration: 'eg. Estimated Time',
    serial: 'eg. Serial Number',
};

export const MAX_OPTIONS = FORM_OPTIONS_MAX;
export const OPTION_MAX_CHARS = 25;

export const FORM_FIELD_SETTINGS = [
    { key: 'decimal', name: 'Decimal', description: 'Doers can enter numbers with decimal places' },
    { key: 'required', name: 'Required', description: 'Doers must fill this field before continuing' },
] as const satisfies readonly SettingDef[];

export type FormFieldSettingKey = (typeof FORM_FIELD_SETTINGS)[number]['key'];

export const parseOptionalNumericSetting = (value: string): number | undefined =>
    value.trim() === '' ? undefined : Number(value);

export const isOptionalNumericSettingValid = (value: string, decimal: boolean): boolean =>
    value.trim() === '' || (decimal ? isDecimalNumber(value.trim()) : Number.isInteger(Number(value)));

export const normalizedOptions = (rows: string[]): string[] => rows.map((row) => row.trim()).filter(Boolean);
