import { describe, expect, it } from 'vitest';
import { iFormUpdate } from 'modules/pipelines/blueprints/blueprints.validation';

const field = { type: 'number', label: 'Quantity', minLength: 1, maxLength: 5 };

describe('decimal form definition validation', () => {
    it('accepts decimal bounds and a decimal default when enabled', () => {
        expect(
            iFormUpdate.schema.safeParse({ form: [{ ...field, decimal: true, min: -0.5, max: 2.75, default: 1.25 }] })
                .success,
        ).toBe(true);
    });

    it('requires whole-number settings when disabled and limits the toggle to number fields', () => {
        for (const config of [{ min: 0.5 }, { max: 2.5, decimal: false }, { default: 1.25 }]) {
            expect(iFormUpdate.schema.safeParse({ form: [{ ...field, ...config }] }).success).toBe(false);
        }
        expect(iFormUpdate.schema.safeParse({ form: [{ ...field, min: 0, max: 2, default: 1 }] }).success).toBe(true);
        expect(
            iFormUpdate.schema.safeParse({ form: [{ type: 'text', label: 'Name', min: 1, max: 10, decimal: true }] })
                .success,
        ).toBe(false);
    });
});

it('accepts text bounds and hints up to 100 characters in Blueprint configuration', () => {
    const field = { type: 'text', label: 'Name', min: 2, max: 100, hint: 'x'.repeat(100) };
    expect(iFormUpdate.schema.safeParse({ form: [field] }).success).toBe(true);
    expect(iFormUpdate.schema.safeParse({ form: [{ ...field, max: 101 }] }).success).toBe(false);
    expect(iFormUpdate.schema.safeParse({ form: [{ ...field, hint: 'x'.repeat(101) }] }).success).toBe(false);
});
