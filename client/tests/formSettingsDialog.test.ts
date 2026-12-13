import { describe, it, expect } from 'vitest';
import { isFormSettingEdited } from 'features/pipelines/projects/dialog/FormSettings/FormSettingsDialog.model';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';

const bothOff: ChainlistFormSetting = {
    setting_internal_form_enabled: false,
    setting_external_form_enabled: false,
    setting_password_protect_form: null,
};
const internalOnly: ChainlistFormSetting = {
    setting_internal_form_enabled: true,
    setting_external_form_enabled: false,
    setting_password_protect_form: null,
};
const externalOnly: ChainlistFormSetting = {
    setting_internal_form_enabled: false,
    setting_external_form_enabled: true,
    setting_password_protect_form: null,
};
const externalLocked: ChainlistFormSetting = { ...externalOnly, setting_password_protect_form: 'Open#25' };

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
        const cached = { setting_internal_form_enabled: false, setting_external_form_enabled: true };
        expect(!isFormSettingEdited(cached as ChainlistFormSetting, externalOnly)).toBe(true);
    });
});
