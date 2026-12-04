import { validateFillField } from 'components/FormEngine/validateFillField';
import type { FormFieldConfig } from 'components/FormEngine';

export type FormPrefill = ReadonlyMap<string, string>;

export function readFormPrefill(query: string): Map<string, string> {
    const fields = new Map<string, string>();
    for (const [label, value] of new URLSearchParams(query)) {
        if (!fields.has(label)) fields.set(label, value);
    }
    return fields;
}

export function getPrefilledValue(field: FormFieldConfig, prefill?: FormPrefill): string | undefined {
    if (field.type === 'photos' || field.type === 'documents') return undefined;
    const value = prefill?.get(field.label);
    return value !== undefined && !validateFillField(field, value) ? value : undefined;
}
