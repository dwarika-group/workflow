import { describe, it, expect } from 'vitest';
import { iProjectFormSettingUpdate } from 'modules/pipelines/projects/projects.validation';

const body = (password?: unknown) => ({
    setting_internal_form_enabled: true,
    setting_external_form_enabled: true,
    ...(password !== undefined ? { setting_password_protect_form: password } : {}),
});

const accepts = (password?: unknown) => iProjectFormSettingUpdate.schema.safeParse(body(password)).success;

describe('form password validation', () => {
    it('accepts a missing password, null, and 5 to 300 printable characters without spaces', () => {
        expect(accepts()).toBe(true);
        expect(accepts(null)).toBe(true);
        expect(accepts('abcde')).toBe(true);
        expect(accepts('Open#25!~{}')).toBe(true);
        expect(accepts('x'.repeat(300))).toBe(true);
    });

    it('rejects empty, too long, spaced or non-ASCII passwords', () => {
        expect(accepts('')).toBe(false);
        expect(accepts('abcd')).toBe(false);
        expect(accepts('x'.repeat(301))).toBe(false);
        expect(accepts('two words')).toBe(false);
        expect(accepts(' lead')).toBe(false);
        expect(accepts('cafés')).toBe(false);
        expect(accepts('পাসওয়ার্ড')).toBe(false);
        expect(accepts(12345)).toBe(false);
    });
});
