import type { JSONContent } from '@tiptap/core';

export const NOTE_MAX_LENGTH = 100_000;
export const NOTE_FORMAT = 'workflow.note';
export type NoteAlignment = 'left' | 'center' | 'right' | 'justify';

export interface NoteEnvelope {
    format: typeof NOTE_FORMAT;
    version: 1;
    content: JSONContent;
    alignment: NoteAlignment;
}

export function isNoteAlignment(value: unknown): value is NoteAlignment {
    return value === 'left' || value === 'center' || value === 'right' || value === 'justify';
}

/** The drawer can recover alignment without loading the editor or Markdown parser. */
export function parseNoteHeader(raw: string): NoteEnvelope | null {
    if (!raw.trimStart().startsWith('{')) return null;
    try {
        const value = JSON.parse(raw);
        if (
            value?.format === NOTE_FORMAT &&
            value.version === 1 &&
            isNoteAlignment(value.alignment) &&
            value.content?.type === 'doc'
        ) {
            return value;
        }
    } catch {
        // Legacy notes and incomplete envelopes may contain arbitrary text.
    }
    return null;
}

export function readNoteAlignment(raw: string): NoteAlignment | undefined {
    return parseNoteHeader(raw)?.alignment;
}
