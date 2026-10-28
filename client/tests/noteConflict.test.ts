import { describe, expect, it } from 'vitest';
import { isNoteConflict } from 'layouts/NoteDrawerLayout/NoteDrawerLayout.model';

describe('isNoteConflict', () => {
    const base = { incoming: 'remote', editing: 'local draft', lastSaved: 'earlier save', focused: true };

    it('flags a different note arriving while the editor is focused', () => {
        expect(isNoteConflict(base)).toBe(true);
    });

    it('stays quiet when the editor is not focused', () => {
        expect(isNoteConflict({ ...base, focused: false })).toBe(false);
    });

    it('stays quiet when the incoming note matches what is being edited', () => {
        expect(isNoteConflict({ ...base, incoming: 'local draft' })).toBe(false);
    });

    it('treats the echo of this device’s own save as no conflict, even after typing more', () => {
        expect(isNoteConflict({ ...base, incoming: 'earlier save', editing: 'earlier save and more' })).toBe(false);
    });

    it('flags a remote note when nothing was saved from this device yet', () => {
        expect(isNoteConflict({ ...base, lastSaved: null })).toBe(true);
    });

    it('does not mistake an empty remote note for an echo when nothing was saved', () => {
        expect(isNoteConflict({ ...base, incoming: '', lastSaved: null })).toBe(true);
    });
});
