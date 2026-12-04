import { describe, it, expect } from 'vitest';
import { parseFormTarget } from 'features/feedbacks/FeedbackForm.config';
import { getFormMenuItems } from 'features/chainlists/timeline/series/TimelineView.model';

type MenuAccess = Parameters<typeof getFormMenuItems>[0];

const menu = (access: Partial<MenuAccess> = {}) =>
    getFormMenuItems({
        canUseFormMenu: true,
        canWrite: false,
        isFamilyDoer: false,
        formSettingPending: false,
        ...access,
    });

const formSubmit = (access: Partial<MenuAccess> = {}) => menu(access).find((item) => item.id === 'form-submit');

describe('Form submit in the Timeline options menu', () => {
    it.each([{ canWrite: true }, { isFamilyDoer: true }, {}])(
        'lets any Timeline viewer open the form dialog',
        (access) => {
            expect(formSubmit(access)).toMatchObject({ disabled: false });
        },
    );

    it('is hidden on a tab that has no form of its own', () => {
        expect(formSubmit({ canUseFormMenu: false, canWrite: true, isFamilyDoer: true })).toBeUndefined();
    });

    it('offers the form dialog to a viewer without settings access', () => {
        expect(menu().map((item) => item.id)).toEqual(['select-project', 'form-submit', 'close-project']);
    });

    it('is disabled while the project is being updated', () => {
        expect(formSubmit({ canWrite: true, formSubmitPending: true })).toMatchObject({
            disabled: true,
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

it('shows a Feedbacks target only when a valid form link is configured', () => {
    expect(parseFormTarget(undefined)).toBeNull();
    expect(parseFormTarget('null')).toBeNull();
    expect(parseFormTarget('https://example.com/form/cproject123/cblueprint456')).toEqual({
        projectId: 'cproject123',
        blueprintId: 'cblueprint456',
    });
});
