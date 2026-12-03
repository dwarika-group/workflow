export type FormFieldType = 'text' | 'number' | 'options' | 'photos' | 'documents' | 'duration' | 'serial';

export interface FormFieldConfig {
    label: string;
    type: FormFieldType;
    required?: boolean;
    decimal?: boolean;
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
