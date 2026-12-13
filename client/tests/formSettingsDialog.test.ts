import { describe, it, expect } from 'vitest';
import {
    isFormSettingEdited,
    rebaseFormSetting,
} from 'features/pipelines/projects/dialog/FormSettings/FormSettingsDialog.model';
import type { FormSettingDraft } from 'features/pipelines/projects/dialog/FormSettings/FormSettingsDialog.types';

const bothOff: FormSettingDraft = {
    setting_internal_form_enabled: false,
    setting_external_form_enabled: false,
    password_required: false,
    setting_password_protect_form: null,
};
const internalOnly: FormSettingDraft = {
    setting_internal_form_enabled: true,
    setting_external_form_enabled: false,
    password_required: false,
    setting_password_protect_form: null,
};
const externalOnly: FormSettingDraft = {
    setting_internal_form_enabled: false,
    setting_external_form_enabled: true,
    password_required: false,
    setting_password_protect_form: null,
};
const externalLocked: FormSettingDraft = {
    ...externalOnly,
    password_required: true,
    setting_password_protect_form: 'Open#25',
};

describe('settings dirty check', () => {
    it('is true only when both the internal and the external setting match', () => {
        expect(!isFormSettingEdited(internalOnly, { ...internalOnly })).toBe(true);
        expect(!isFormSettingEdited(bothOff, { ...bothOff })).toBe(true);
        expect(!isFormSettingEdited(internalOnly, externalOnly)).toBe(false);
        expect(!isFormSettingEdited(bothOff, internalOnly)).toBe(false);
        expect(!isFormSettingEdited(bothOff, externalOnly)).toBe(false);
    });

    it('also compares the form password, treating a missing one as no password', () => {
        expect(!isFormSettingEdited(externalLocked, { ...externalLocked })).toBe(true);
        expect(!isFormSettingEdited(externalLocked, externalOnly)).toBe(false);
        expect(
            !isFormSettingEdited(externalLocked, { ...externalLocked, setting_password_protect_form: 'open#25' }),
        ).toBe(false);
        const cached = {
            setting_internal_form_enabled: false,
            setting_external_form_enabled: true,
            password_required: false,
        };
        expect(!isFormSettingEdited(cached as FormSettingDraft, externalOnly)).toBe(true);
    });
});

it('preserves an existing server password when another setting is changed', () => {
    const existing = { ...externalOnly, password_required: true, setting_password_protect_form: undefined };
    const draft = { ...existing, setting_internal_form_enabled: true };
    const live = { ...existing, serial_number_limit: 10 };
    const rebased = rebaseFormSetting(draft, existing, live);
    expect(rebased).toEqual({
        setting_internal_form_enabled: true,
        setting_external_form_enabled: true,
        password_required: true,
        serial_number_limit: 10,
    });
});
