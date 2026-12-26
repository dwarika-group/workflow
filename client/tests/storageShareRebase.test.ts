import { describe, expect, it, vi } from 'vitest';

vi.mock('providers/AuthProvider', () => ({ hasModuleAccess: () => true }));

import { rebaseShareDraft } from 'features/storage/dialog/Share/ShareDialog.model';

describe('share dialog rebase', () => {
    const previous = { isPublic: false, recipientIds: ['a', 'b'] };

    it('drops a recipient who removed themselves while keeping the owner edits', () => {
        const draft = { isPublic: true, recipientIds: ['a', 'b', 'c'] };
        const incoming = { isPublic: false, recipientIds: ['a'] };
        expect(rebaseShareDraft(draft, previous, incoming)).toEqual({ isPublic: true, recipientIds: ['a', 'c'] });
    });

    it('follows untouched fields and adds recipients shared from elsewhere once', () => {
        const draft = { isPublic: false, recipientIds: ['a'] };
        const incoming = { isPublic: true, recipientIds: ['a', 'b', 'd'] };
        expect(rebaseShareDraft(draft, previous, incoming)).toEqual({ isPublic: true, recipientIds: ['a', 'd'] });
    });
});
