import { describe, it, expect } from 'vitest';
import { getFormMenuItems } from 'features/chainlists/timeline/series/TimelineView.model';

type MenuAccess = Parameters<typeof getFormMenuItems>[0];

const menu = (access: Partial<MenuAccess> = {}) =>
    getFormMenuItems({
        canUseFormMenu: true,
        canWrite: false,
        isFamilyDoer: false,
        permissionsPending: false,
        internalFormEnabled: true,
        formSettingPending: false,
        ...access,
    });

const formSubmit = (access: Partial<MenuAccess> = {}) => menu(access).find((item) => item.id === 'form-submit');

describe('Form submit in the Timeline options menu', () => {
    it('is offered to write users who are not a doer on any step', () => {
        expect(formSubmit({ canWrite: true })).toMatchObject({ disabled: false });
    });

    it('is still offered to doers without write access', () => {
        expect(formSubmit({ isFamilyDoer: true })).toMatchObject({ disabled: false });
    });

    it('is hidden from read users who are not a doer on any step', () => {
        expect(formSubmit()).toBeUndefined();
    });

    it('is hidden on a tab that has no form of its own', () => {
        expect(formSubmit({ canUseFormMenu: false, canWrite: true, isFamilyDoer: true })).toBeUndefined();
    });

    it('is greyed out while Accept Internal Responses is off', () => {
        expect(formSubmit({ canWrite: true, internalFormEnabled: false })).toMatchObject({ disabled: true });
        expect(formSubmit({ isFamilyDoer: true, internalFormEnabled: false })).toMatchObject({ disabled: true });
    });

    it('is greyed out for write-only access while a change to your own permissions can still be undone', () => {
        expect(formSubmit({ canWrite: true, permissionsPending: true })).toMatchObject({ disabled: true });
        expect(formSubmit({ canWrite: true, isFamilyDoer: true, permissionsPending: true })).toMatchObject({
            disabled: false,
        });
    });

    it('sits before Form settings, which is greyed out only by its own pending save', () => {
        const items = menu({ canWrite: true, formSettingPending: true });

        expect(items.map((item) => item.id)).toEqual([
            'select-project',
            'form-submit',
            'form-settings',
            'close-project',
        ]);
        expect(items.find((item) => item.id === 'form-submit')).toMatchObject({ disabled: false });
        expect(items.find((item) => item.id === 'form-settings')).toMatchObject({ disabled: true });
    });
});
