import type { JSONContent } from '@tiptap/core';
import { readNoteEnvelopeHeader, type NoteEnvelopeHeader } from '@shared/note-format';

export { isNoteAlignment, NOTE_FORMAT, NOTE_MAX_LENGTH } from '@shared/note-format';
export type { NoteAlignment } from '@shared/note-format';

export type NoteEnvelope = NoteEnvelopeHeader<JSONContent>;

export const parseNoteHeader = (raw: string): NoteEnvelope | null => readNoteEnvelopeHeader(raw) as NoteEnvelope | null;

export const readNoteAlignment = (raw: string) => parseNoteHeader(raw)?.alignment;
