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
    'text' | 'number' | 'options' | 'photos' | 'documents' | 'duration' | 'serial',
    string
> = {
    text: 'eg. Name',
    number: 'eg. Quantity',
    options: 'eg. Department',
    photos: 'eg. Receipt Photo',
    documents: 'eg. ID Proof',
    duration: 'eg. Estimated Time',
    serial: 'eg. Serial Number',
};

export const MAX_OPTIONS = 20;
export const OPTION_MAX_CHARS = 50;

export const SCHEMA_FIELD_SETTINGS = [
    { key: 'required', name: 'Required', description: 'Doers must fill this field before continuing' },
] as const satisfies readonly SettingDef[];

export type SchemaFieldSettingKey = (typeof SCHEMA_FIELD_SETTINGS)[number]['key'];
