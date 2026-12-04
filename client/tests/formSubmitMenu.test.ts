import { describe, it, expect } from 'vitest';
import { parseFormTarget } from 'features/feedbacks/FeedbackForm.config';
import { getFormMenuItems } from 'features/chainlists/timeline/series/TimelineView.model';

type MenuAccess = Parameters<typeof getFormMenuItems>[0];

const menu = (access: Partial<MenuAccess> = {}) =>
    getFormMenuItems({
        canUseFormMenu: true,
        canWrite: false,
        isFamilyDoer: false,
        formAcceptsResponses: false,
        formSettingPending: false,
        ...access,
    });

const formSubmit = (access: Partial<MenuAccess> = {}) => menu(access).find((item) => item.id === 'form-submit');

describe('Form submit in the Timeline options menu', () => {
    it('is disabled for write users when the form does not accept their responses', () => {
        expect(formSubmit({ canWrite: true })).toMatchObject({ disabled: true });
    });

    it('is still offered to doers without write access', () => {
        expect(formSubmit({ isFamilyDoer: true, formAcceptsResponses: true })).toMatchObject({ disabled: false });
    });

    it('is hidden from read users who are not a doer on any step', () => {
        expect(formSubmit()).toBeUndefined();
    });

    it('is hidden on a tab that has no form of its own', () => {
        expect(formSubmit({ canUseFormMenu: false, canWrite: true, isFamilyDoer: true })).toBeUndefined();
    });

    it('offers an externally enabled form even to a user without settings access', () => {
        expect(menu({ formAcceptsResponses: true }).map((item) => item.id)).toEqual([
            'select-project',
            'form-submit',
            'close-project',
        ]);
    });

    it('is disabled while the project is being updated', () => {
        expect(formSubmit({ canWrite: true, formAcceptsResponses: true, formSubmitPending: true })).toMatchObject({
            disabled: true,
        });
    });

    it('sits before Form settings, which is greyed out only by its own pending save', () => {
        const items = menu({ canWrite: true, formSettingPending: true, formAcceptsResponses: true });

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

it('shows a Feedbacks target only when a valid form link is configured', () => {
    expect(parseFormTarget(undefined)).toBeNull();
    expect(parseFormTarget('null')).toBeNull();
    expect(parseFormTarget('https://example.com/form/cproject123/cblueprint456')).toEqual({
        projectId: 'cproject123',
        blueprintId: 'cblueprint456',
    });
});
