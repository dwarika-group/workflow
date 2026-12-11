import { describe, it, expect } from 'vitest';
import { parseFormTarget } from 'features/feedbacks/FeedbackForm.config';
import { getFormMenuItems } from 'features/chainlists/timeline/series/TimelineView.model';

type MenuAccess = Parameters<typeof getFormMenuItems>[0];

const menu = (access: Partial<MenuAccess> = {}) =>
    getFormMenuItems({
        canUseFormMenu: true,
        canWrite: false,
        isFamilyDoer: false,
        ...access,
    });

const formSubmit = (access: Partial<MenuAccess> = {}) => menu(access).find((item) => item.id === 'form-submit');

describe('Form submit in the Timeline options menu', () => {
    it.each([{ canWrite: true }, { isFamilyDoer: true }, {}])(
        'lets any Timeline viewer open the form dialog',
        (access) => {
            expect(formSubmit(access)).toBeDefined();
        },
    );

    it('is hidden on a tab that has no form of its own', () => {
        expect(formSubmit({ canUseFormMenu: false, canWrite: true, isFamilyDoer: true })).toBeUndefined();
    });

    it('offers the form dialog to a viewer without settings access', () => {
        expect(menu().map((item) => item.id)).toEqual(['select-project', 'form-submit', 'close-project']);
    });

    it('gives the Options button no actions while the Timeline or form settings are pending', () => {
        expect(menu({ canWrite: true, pending: true })).toEqual([]);
    });

    it('puts Form submit before Form settings when the menu is available', () => {
        expect(menu({ canWrite: true }).map((item) => item.id)).toEqual([
            'select-project',
            'form-submit',
            'form-settings',
            'close-project',
        ]);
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
