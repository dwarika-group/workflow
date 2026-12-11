import { validLocationResponse } from '@shared/form-location';
import { toMinutes } from './duration';
import { getFormResponseMaxChars, formatDecimalNumber, isDecimalNumber } from './FormEngine.model';
import type { DurationUnit } from './duration';
import type { FormFieldConfig, FieldValue } from './FormEngine.types';

const isRequired = (field: FormFieldConfig) =>
    field.type === 'duration' || field.type === 'serial' || field.required === true;

export function validateFillField(field: FormFieldConfig, value: FieldValue): string {
    const required = isRequired(field);
    const fail = (message: string) => field.error || message;

    if (field.type === 'location')
        return validLocationResponse(field, value, required) ? '' : fail('Select a valid location.');

    if (field.type === 'photos' || field.type === 'documents') {
        const urls = Array.isArray(value) ? value : [];
        if (required && urls.length === 0) return fail('This field is required.');
        if (field.max !== undefined && urls.length > field.max)
            return fail(`Maximum ${field.max} ${field.type === 'photos' ? 'photos' : 'documents'} allowed.`);
        return '';
    }

    const maxLength = getFormResponseMaxChars(field);
    if (typeof value === 'string' && value.length > maxLength) return fail(`Must be at most ${maxLength} characters.`);
    const str = typeof value === 'string' ? value.trim() : '';
    if (required && str.length === 0) return fail('This field is required.');
    if (str.length === 0) return '';

    if (field.type === 'options') {
        return (field.options ?? []).map((o) => String(o)).includes(str) ? '' : fail('Please select a valid option.');
    }

    if (field.type === 'duration' || field.type === 'number' || field.type === 'serial') {
        if (field.type === 'number' && field.decimal) {
            if (!isDecimalNumber(str)) return fail('Must be a number.');
        } else if (!/^\d+$/.test(str)) {
            return fail('Must be a whole number.');
        }
        if (field.type === 'number' && field.minLength !== undefined && str.length < field.minLength)
            return fail(`Must be at least ${field.minLength} characters.`);
        if (field.min !== undefined && Number(str) < field.min) return fail(`Must be at least ${field.min}.`);
        if (field.max !== undefined && Number(str) > field.max) return fail(`Must be at most ${field.max}.`);
        return '';
    }

    if (field.min !== undefined && str.length < field.min) return fail(`Must be at least ${field.min} characters.`);
    if (field.regex) {
        let matches = true;
        try {
            matches = new RegExp(field.regex).test(str);
        } catch {
            matches = true;
        }
        if (!matches) return fail('Invalid format.');
    }
    return '';
}

export const defaultValue = (field: FormFieldConfig): FieldValue => {
    if (field.type === 'photos' || field.type === 'documents') return [];
    if (field.default === undefined) return '';
    if (field.type === 'duration') {
        if (!Array.isArray(field.default)) return '';
        return String(toMinutes(field.default[0] as DurationUnit, Number(field.default[1])));
    }
    if (field.type === 'options') {
        return (field.options ?? []).map((o) => String(o)).includes(String(field.default)) ? String(field.default) : '';
    }
    if (field.type === 'number' && field.decimal && typeof field.default === 'number') {
        return formatDecimalNumber(field.default);
    }
    return String(field.default);
};
