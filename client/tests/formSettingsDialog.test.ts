import { describe, it, expect } from 'vitest';
import {
    DEFAULT_FORM_SETTING,
    getFormSettingsDialogValue,
    getFormSettingForceEnable,
    isFormSettingPending,
    isSameFormSetting,
} from 'features/chainlists/timeline/series/TimelineView.model';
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

describe('getFormSettingsDialogValue', () => {
    it('reads the committed server value for the dialog-bound blueprint, not the viewed tab', () => {
        const formSettings = { A: internalOnly, B: bothOff };
        expect(getFormSettingsDialogValue('A', {}, formSettings)).toEqual(internalOnly);
        expect(getFormSettingsDialogValue('B', {}, formSettings)).toEqual(bothOff);
    });

    it("an in-flight undo on tab A does not leak into tab B's dialog value", () => {
        const formSettings = { A: bothOff, B: bothOff };
        const restoreValues = { A: externalOnly };

        expect(getFormSettingsDialogValue('A', restoreValues, formSettings)).toEqual(externalOnly);
        expect(getFormSettingsDialogValue('B', restoreValues, formSettings)).toEqual(bothOff);
    });

    it('returns both settings off when no blueprint is bound to the dialog', () => {
        expect(getFormSettingsDialogValue(null, { A: internalOnly }, { A: externalOnly })).toEqual(
            DEFAULT_FORM_SETTING,
        );
    });

    it('returns both settings off for a blueprint that has no saved settings', () => {
        expect(getFormSettingsDialogValue('C', {}, { A: internalOnly })).toEqual(DEFAULT_FORM_SETTING);
        expect(getFormSettingsDialogValue('C', {}, undefined)).toEqual(DEFAULT_FORM_SETTING);
    });
});

describe('isSameFormSetting', () => {
    it('is true only when both the internal and the external setting match', () => {
        expect(isSameFormSetting(internalOnly, { ...internalOnly })).toBe(true);
        expect(isSameFormSetting(bothOff, { ...bothOff })).toBe(true);
        expect(isSameFormSetting(internalOnly, externalOnly)).toBe(false);
        expect(isSameFormSetting(bothOff, internalOnly)).toBe(false);
        expect(isSameFormSetting(bothOff, externalOnly)).toBe(false);
    });

    it('also compares the form password, treating a missing one as no password', () => {
        expect(isSameFormSetting(externalLocked, { ...externalLocked })).toBe(true);
        expect(isSameFormSetting(externalLocked, externalOnly)).toBe(false);
        expect(isSameFormSetting(externalLocked, { ...externalLocked, setting_password_protect_form: 'open#25' })).toBe(
            false,
        );
        const cached = { setting_internal_form_enabled: false, setting_external_form_enabled: true };
        expect(isSameFormSetting(cached as ChainlistFormSetting, externalOnly)).toBe(true);
    });
});

describe('getFormSettingForceEnable', () => {
    it('is only true for the blueprint currently holding a restore value', () => {
        const restoreValues = { A: internalOnly };
        expect(getFormSettingForceEnable('A', restoreValues)).toBe(true);
        expect(getFormSettingForceEnable('B', restoreValues)).toBe(false);
        expect(getFormSettingForceEnable(null, restoreValues)).toBe(false);
    });
});

describe('isFormSettingPending', () => {
    it('tracks multiple blueprints pending at once, independently', () => {
        const pending = new Set(['A', 'B']);
        expect(isFormSettingPending('A', pending)).toBe(true);
        expect(isFormSettingPending('B', pending)).toBe(true);
        expect(isFormSettingPending('C', pending)).toBe(false);
    });

    it("saving tab B does not clear tab A's own pending flag", () => {
        const pending = new Set<string>();
        pending.add('A');
        pending.add('B');
        pending.delete('B');

        expect(isFormSettingPending('A', pending)).toBe(true);
        expect(isFormSettingPending('B', pending)).toBe(false);
    });

    it('returns false with no selected blueprint', () => {
        expect(isFormSettingPending(null, new Set(['A']))).toBe(false);
    });
});
