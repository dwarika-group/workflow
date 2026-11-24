import type { Editor, JSONContent } from '@tiptap/core';
import { isInTable, selectedRect } from '@tiptap/pm/tables';
import type { Theme } from '@mui/material/styles';
import { NOTE_MAX_LENGTH } from './noteFormat';
export type { NoteAlignment } from './noteFormat';

export const NOTE_TABLE_RADIUS = 1;

export function isSafeNoteLink(value: string): boolean {
    if (!value || [...value].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127))
        return false;
    const scheme = /^([a-z][a-z\d+.-]*):/i.exec(value)?.[1]?.toLowerCase();
    return scheme === undefined
        ? !/^[^/#?]*:/.test(value)
        : ['http', 'https', 'mailto', 'tel', 'irc', 'ircs', 'xmpp'].includes(scheme);
}

export function normalizeNoteLink(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) return '';
    const href = /^(?:[a-z][a-z\d+.-]*:|\.{1,2}\/|[/?#])/i.test(trimmed) ? trimmed : 'https://' + trimmed;
    if (!isSafeNoteLink(href)) return null;
    if (/^https?:/i.test(href)) {
        try {
            return new URL(href).href;
        } catch {
            return null;
        }
    }
    return href;
}

export function isSafeNoteImage(value: string): boolean {
    if (!value || [...value].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127))
        return false;
    const scheme = /^([a-z][a-z\d+.-]*):/i.exec(value)?.[1]?.toLowerCase();
    return scheme === undefined ? !/^[^/#?]*:/.test(value) : scheme === 'http' || scheme === 'https';
}

export function tableFromNoteSelection(selected: string): JSONContent | null {
    const text = selected.trim();
    let rows: string[][];
    if (!text) {
        rows = Array.from({ length: 3 }, () => ['', '', '']);
    } else {
        const lines = text
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean);
        const separator = lines.some((line) => line.includes('\t'))
            ? '\t'
            : lines.some((line) => line.includes(','))
              ? ','
              : lines.some((line) => line.includes('|'))
                ? '|'
                : null;
        rows = lines.map((line) => (separator ? line.split(separator).map((cell) => cell.trim()) : [line]));
        if (separator === '|') {
            rows = rows
                .map((row) => {
                    if (row[0] === '') row = row.slice(1);
                    if (row.at(-1) === '') row = row.slice(0, -1);
                    return row;
                })
                .filter((row) => row.length > 0 && !row.every((cell) => /^[-:]+$/.test(cell)));
        }
        if (!rows.length) rows = [['']];
    }
    const width = rows.reduce((widest, row) => Math.max(widest, row.length), 1);
    // Padding uneven rows can expand a short selection into millions of cells.
    const smallestCell = '{"type":"tableCell","content":[{"type":"paragraph"}]}';
    if (width * rows.length * smallestCell.length > NOTE_MAX_LENGTH) return null;
    return {
        type: 'table',
        content: rows.map((row, rowIndex) => ({
            type: 'tableRow',
            content: Array.from({ length: width }, (_, column) => ({
                type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
                content: [
                    { type: 'paragraph', ...(row[column] ? { content: [{ type: 'text', text: row[column] }] } : {}) },
                ],
            })),
        })),
    };
}

export function readNoteTableSelection(editor: Editor) {
    if (!isInTable(editor.state)) return null;
    const { tableStart, map } = selectedRect(editor.state);
    return { tableStart, rows: map.height, columns: map.width };
}

export const noteEditorSx = {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    '&[data-note-empty] .tiptap::before': {
        content: '"Take a note..."',
        position: 'absolute',
        insetInline: (theme: Theme) => theme.spacing(1.5),
        color: 'text.disabled',
        pointerEvents: 'none',
    },
    '& .tiptap': {
        p: 1.5,
        flex: 1,
        outline: 'none',
        fontFamily: 'inherit',
        fontSize: '0.875rem',
        lineHeight: 1.7,
        overflowWrap: 'anywhere',
        whiteSpace: 'pre-wrap',
        cursor: 'text',
        '& [style*="text-align: left"]': { direction: 'ltr' },
        '& [style*="text-align: right"], & [style*="text-align: center"], & [style*="text-align: justify"]': {
            direction: 'rtl',
        },
        '& p': { mt: 0, mb: 0.5 },
        position: 'relative',
        '& ul, & ol': { paddingInline: '20px', mt: 0, mb: 0.5 },
        '& li': { mb: 0.25, direction: 'var(--note-list-direction)' },
        '& li:has(> [style*="text-align:"]:first-child, > div > [style*="text-align:"]:first-child)': {
            direction: 'ltr',
        },
        '& li:has(> [style*="text-align: right"]:first-child, > div > [style*="text-align: right"]:first-child)': {
            direction: 'rtl',
        },
        '& li p': { m: 0 },
        '& ul[data-type="taskList"]': { listStyle: 'none', paddingInline: 0 },
        '& ul[data-type="taskList"] > li': { display: 'flex', alignItems: 'flex-start', gap: 0.75 },
        '& ul[data-type="taskList"] > li > label': { flex: '0 0 auto', userSelect: 'none', lineHeight: 1.7 },
        '& ul[data-type="taskList"] > li > label input': {
            accentColor: (theme: Theme) => theme.palette.primary.main,
            cursor: 'pointer',
        },
        '& ul[data-type="taskList"] > li > div': { flex: 1, minWidth: 0 },
        '& h1': { fontSize: '1.6em', mt: 1, mb: 0.5, fontWeight: 700 },
        '& h2': { fontSize: '1.3em', mt: 1, mb: 0.5, fontWeight: 700 },
        '& h3': { fontSize: '1.1em', mt: 1, mb: 0.5, fontWeight: 700 },
        '& h4': { fontSize: '1em', mt: 1, mb: 0.5, fontWeight: 700 },
        '& h5': { fontSize: '0.9em', mt: 1, mb: 0.5, fontWeight: 700 },
        '& h6': { fontSize: '0.8em', mt: 1, mb: 0.5, fontWeight: 700 },
        '& hr': { border: 0, borderTop: '1px solid', borderColor: 'divider', my: 1.5 },
        '& code': { fontFamily: 'monospace', fontSize: '0.8em', bgcolor: 'action.hover', px: 0.5, borderRadius: 0.5 },
        '& pre': {
            bgcolor: 'action.hover',
            p: 1,
            borderRadius: 1,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            mb: 0.5,
        },
        '& pre code': { bgcolor: 'transparent', px: 0 },
        '& blockquote': {
            borderInlineStart: '3px solid',
            borderColor: 'divider',
            paddingInlineStart: '12px',
            marginInlineStart: 0,
            marginInlineEnd: 0,
            color: 'text.secondary',
            mb: 0.5,
        },
        '& a': { color: 'primary.main', textDecoration: 'underline' },
        '& img': { maxWidth: '100%', height: 'auto' },
        '& mark': { bgcolor: 'primary.main', color: 'primary.contrastText', px: 0.25, borderRadius: '2px' },
        '& .tableWrapper': { display: 'flex', flexDirection: 'column', maxWidth: '100%', overflowX: 'auto', my: 1 },
        '& table': {
            borderCollapse: 'separate',
            borderSpacing: 0,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: NOTE_TABLE_RADIUS,
            overflow: 'hidden',
            width: '100%',
            tableLayout: 'fixed',
        },
        '& td, & th': {
            borderInlineEnd: '1px solid',
            borderBottom: '1px solid',
            borderColor: 'divider',
            px: 0.75,
            py: 0.5,
            verticalAlign: 'top',
            position: 'relative',
            minWidth: '1em',
        },
        '& tr > :last-child': { borderInlineEnd: 0 },
        '& tbody > tr:last-child > *': { borderBottom: 0 },
        '& th': { bgcolor: 'action.hover', fontWeight: 700 },
        '& .selectedCell::after': {
            content: '""',
            position: 'absolute',
            inset: 0,
            bgcolor: 'action.selected',
            pointerEvents: 'none',
        },
        '& .ProseMirror-selectednode': { outline: '2px solid', outlineColor: 'primary.main' },
    },
} as const;
