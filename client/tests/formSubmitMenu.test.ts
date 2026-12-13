import { describe, it, expect } from 'vitest';
import { parseFormTarget } from 'features/feedbacks/FeedbackForm.config';
import { getFormMenuItems } from 'features/chainlists/timeline/series/TimelineView.model';

describe('Form submit in the Timeline options menu', () => {
    it('offers Form submit for a Timeline with a form', () => {
        expect(getFormMenuItems({ canUseFormMenu: true }).map(({ id }) => id)).toEqual([
            'select-project',
            'form-submit',
            'close-project',
        ]);
    });
    it('omits Form submit for a linked Timeline without its own form', () => {
        expect(getFormMenuItems({ canUseFormMenu: false }).map(({ id }) => id)).toEqual([
            'select-project',
            'close-project',
        ]);
    });
    it('disables menu actions when a change is pending', () => {
        expect(getFormMenuItems({ canUseFormMenu: true, pending: true })).toEqual([]);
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
