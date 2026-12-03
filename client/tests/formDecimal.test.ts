import { describe, expect, it } from 'vitest';
import type { FormFieldConfig } from 'components/FormEngine/FormEngine.types';
import { defaultValue, validateFillField } from 'components/FormEngine/validateFillField';
import { buildFormExport, validateForm } from 'features/pipelines/blueprints/dialog/Form/FormDesignerDialog.model';

const field: FormFieldConfig = {
    label: 'Quantity',
    type: 'number',
    decimal: true,
    min: -0.5,
    max: 2.75,
    minLength: 1,
    maxLength: 5,
    default: 1.25,
};

describe('decimal number fields', () => {
    it('preserves the setting, bounds and default in a form export', () => {
        expect(validateForm([field], false)).toEqual({});
        expect(buildFormExport([field]).fields).toEqual([field]);
        expect(defaultValue(field)).toBe('1.25');
        expect(defaultValue({ ...field, default: 0.0000001 })).toBe('0.0000001');
    });

    it('validates decimals by value and keeps the character limit', () => {
        for (const value of ['-.5', '2', '2.75']) expect(validateFillField(field, value)).toBe('');
        expect(validateFillField(field, '-0.51')).toContain('-0.5');
        expect(validateFillField(field, '2.76')).toContain('2.75');
        expect(validateFillField(field, '0.1234')).toContain('5 characters');
        expect(validateFillField(field, '1e0')).toBe('Must be a number.');
    });

    it('keeps existing number fields whole-number only', () => {
        const whole = { ...field, decimal: undefined, min: 0, max: 3, default: 2 };
        expect(validateForm([whole], false)).toEqual({});
        expect(validateForm([{ ...whole, max: 2.75 }], false).error).toContain('whole number');
        expect(validateFillField(whole, '2.5')).toBe('Must be a whole number.');
    });
});
