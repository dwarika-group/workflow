import { describe, expect, it, vi } from 'vitest';
import { refuseFileDrop } from 'components/NoteEditor/NoteEditor.model';

const drag = (types: string[]) => {
    const dataTransfer = { types, dropEffect: 'copy' } as unknown as DataTransfer;
    return { dataTransfer, preventDefault: vi.fn() };
};

describe('note file drop', () => {
    it('refuses dropped files so the browser never opens them', () => {
        const event = drag(['Files']);
        expect(refuseFileDrop(event)).toBe(true);
        expect(event.preventDefault).toHaveBeenCalledOnce();
        expect(event.dataTransfer.dropEffect).toBe('none');
    });

    it('lets dropped text through to the note', () => {
        const event = drag(['text/plain', 'text/html']);
        expect(refuseFileDrop(event)).toBe(false);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(event.dataTransfer.dropEffect).toBe('copy');
    });
});
