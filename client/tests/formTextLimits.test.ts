import { describe, expect, it } from 'vitest';
import { getFormResponseMaxChars } from 'components/FormEngine/FormEngine.model';
import { validateFillField } from 'components/FormEngine/validateFillField';
import type { FormFieldConfig } from 'components/FormEngine/FormEngine.types';

describe('Blueprint text fields', () => {
    it('uses the form designer bounds up to the 100 character ceiling', () => {
        const field: FormFieldConfig = { label: 'Name', type: 'text', min: 2, max: 100 };
        expect(getFormResponseMaxChars(field)).toBe(100);
        expect(validateFillField(field, 'x'.repeat(100))).toBe('');
        expect(validateFillField(field, 'x'.repeat(101))).toMatch(/at most 100/);
        expect(validateFillField(field, 'x')).toMatch(/at least 2/);
        expect(getFormResponseMaxChars({ ...field, max: 40 })).toBe(40);
        expect(validateFillField({ ...field, max: 40 }, 'x'.repeat(41))).toMatch(/at most 40/);
    });

    it('keeps the configured length for number fields', () => {
        const field: FormFieldConfig = { label: 'Quantity', type: 'number', maxLength: 3 };
        expect(getFormResponseMaxChars(field)).toBe(3);
        expect(validateFillField(field, '1234')).toMatch(/at most 3/);
    });
});
