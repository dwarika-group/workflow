import { getSchema } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { isSafeNoteImage, isSafeNoteLink } from './NoteEditor.model';
import { noteExtensions } from './noteExtensions';
import { isNoteAlignment, NOTE_FORMAT, parseNoteHeader } from './noteFormat';
import type { NoteAlignment, NoteEnvelope } from './noteFormat';

export { NOTE_FORMAT, NOTE_MAX_LENGTH } from './noteFormat';
export type { NoteAlignment, NoteEnvelope } from './noteFormat';

export const emptyNoteDocument = (): JSONContent => ({ type: 'doc', content: [{ type: 'paragraph' }] });
const schema = getSchema(noteExtensions());

function record(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// ProseMirror ignores children on text nodes and text on other nodes when decoding JSON.
// Reject those shapes so opening a damaged note cannot silently discard its contents.
function hasNodeShape(node: unknown): boolean {
    if (!record(node) || typeof node.type !== 'string') return false;
    if (node.attrs !== undefined && !record(node.attrs)) return false;
    if (
        node.marks !== undefined &&
        (!Array.isArray(node.marks) ||
            !node.marks.every(
                (mark) =>
                    record(mark) && typeof mark.type === 'string' && (mark.attrs === undefined || record(mark.attrs)),
            ))
    )
        return false;
    if (node.type === 'text')
        return typeof node.text === 'string' && node.text.length > 0 && node.content === undefined;
    return (
        node.text === undefined &&
        (node.content === undefined || (Array.isArray(node.content) && node.content.every(hasNodeShape)))
    );
}

function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): boolean {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

function hasSafeAttributes(node: JSONContent): boolean {
    const attrs = node.attrs ?? {};
    if (attrs.textAlign != null && !isNoteAlignment(attrs.textAlign)) return false;
    switch (node.type) {
        case 'heading':
            if (!integer(attrs.level, 1, 6)) return false;
            return integer(attrs.indent, 0, 8);
        case 'paragraph':
            return integer(attrs.indent, 0, 8);
        case 'orderedList':
            return Number.isSafeInteger(attrs.start) && [null, '1', 'a', 'A', 'i', 'I'].includes(attrs.type);
        case 'taskItem':
            return typeof attrs.checked === 'boolean';
        case 'codeBlock':
            return attrs.language === null || typeof attrs.language === 'string';
        case 'image':
            return (
                typeof attrs.src === 'string' &&
                isSafeNoteImage(attrs.src) &&
                [attrs.alt, attrs.title].every((value) => value === null || typeof value === 'string') &&
                [attrs.width, attrs.height].every(
                    (value) => value === null || typeof value === 'string' || integer(value, 0),
                )
            );
        case 'tableHeader':
        case 'tableCell':
            // Browsers limit colspan to 1000. Unbounded spans would expand into DOM columns.
            return (
                integer(attrs.colspan, 1, 1000) &&
                integer(attrs.rowspan, 1, 65534) &&
                [null, 'left', 'right', 'center'].includes(attrs.align) &&
                (attrs.colwidth === null ||
                    (Array.isArray(attrs.colwidth) &&
                        attrs.colwidth.length === attrs.colspan &&
                        attrs.colwidth.every((width: unknown) => integer(width, 0))))
            );
        default:
            return true;
    }
}

function sanitizeAttributes(node: JSONContent): boolean {
    if (!hasSafeAttributes(node)) return false;
    for (const mark of node.marks ?? []) {
        if (mark.type !== 'link') continue;
        const attrs = mark.attrs;
        if (typeof attrs?.href !== 'string' || !isSafeNoteLink(attrs.href)) return false;
        mark.attrs = {
            href: attrs.href,
            target: '_blank',
            rel: 'noopener noreferrer nofollow',
            class: null,
            title: typeof attrs.title === 'string' ? attrs.title : null,
            underlined: attrs.underlined !== false,
        };
    }
    return (node.content ?? []).every(sanitizeAttributes);
}

/** Decode with the same schema that the editor mounts. Its JSON contains only declared attributes. */
export function normalizeNoteDocument(value: unknown): JSONContent {
    if (!hasNodeShape(value) || (value as JSONContent).type !== 'doc') throw new Error('Invalid note document');
    const document = schema.nodeFromJSON(value);
    document.check();
    const content: JSONContent = document.toJSON();
    if (!sanitizeAttributes(content)) throw new Error('Invalid note attributes');
    return content;
}

export function readNoteEnvelope(raw: string): NoteEnvelope | null {
    const note = parseNoteHeader(raw);
    if (!note) return null;
    try {
        return {
            format: NOTE_FORMAT,
            version: 1,
            alignment: note.alignment,
            content: normalizeNoteDocument(note.content),
        };
    } catch {
        return null;
    }
}

export function serializeNote(content: JSONContent, alignment: NoteAlignment): string {
    return JSON.stringify({ format: NOTE_FORMAT, version: 1, content, alignment } satisfies NoteEnvelope);
}
