export const NOTE_MAX_LENGTH = 100_000;
export const NOTE_FORMAT = 'workflow.note';
export const NOTE_ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;
export type NoteAlignment = (typeof NOTE_ALIGNMENTS)[number];

export interface NoteEnvelopeHeader<Content = { type: 'doc' }> {
    format: typeof NOTE_FORMAT;
    version: 1;
    alignment: NoteAlignment;
    content: Content;
}

export const isNoteAlignment = (value: unknown): value is NoteAlignment =>
    NOTE_ALIGNMENTS.includes(value as NoteAlignment);

export const readNoteEnvelopeHeader = (raw: string): NoteEnvelopeHeader | null => {
    if (!raw.trimStart().startsWith('{')) return null;
    try {
        const value = JSON.parse(raw);
        return value?.format === NOTE_FORMAT &&
            value.version === 1 &&
            isNoteAlignment(value.alignment) &&
            value.content?.type === 'doc'
            ? value
            : null;
    } catch {
        return null;
    }
};
