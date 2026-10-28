export type FormFieldType = 'text' | 'number' | 'options' | 'photos' | 'documents' | 'duration' | 'serial';

export interface FormFieldSchema {
    label: string;
    type: FormFieldType;
    required?: boolean;
    regex?: string;
    error?: string;
    hint?: string;
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
    options?: (string | number)[];
    default?: string | number | [string, number];
    row?: number;
}

export type FieldValue = string | string[];
