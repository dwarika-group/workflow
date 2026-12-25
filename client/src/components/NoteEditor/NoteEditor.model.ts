import type { Editor, JSONContent } from '@tiptap/core';
import { Fragment, Slice } from '@tiptap/pm/model';
import type { Node, ResolvedPos } from '@tiptap/pm/model';
import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import { isHistoryTransaction } from '@tiptap/pm/history';
import { canJoin, Mapping } from '@tiptap/pm/transform';
import type { MapResult } from '@tiptap/pm/transform';
import { CellSelection, isInTable, selectedRect, TableMap } from '@tiptap/pm/tables';
import { PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import { SYNTAX_COLORS_SX } from 'utils/syntaxHighlight';
import { NOTE_MAX_LENGTH, type NoteAlignment } from './noteFormat';
export type { NoteAlignment } from './noteFormat';

export const carriesFiles = (data: Pick<DataTransfer, 'types'> | null | undefined): boolean =>
    !!data && Array.from(data.types).includes('Files');

export const refuseFileDrop = (event: Pick<DragEvent, 'dataTransfer' | 'preventDefault'>): boolean => {
    if (!carriesFiles(event.dataTransfer)) return false;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
    return true;
};

export const hideFileDropCursor = (
    event: Pick<DragEvent, 'dataTransfer' | 'preventDefault' | 'stopImmediatePropagation'>,
): boolean => {
    if (!refuseFileDrop(event)) return false;
    event.stopImmediatePropagation();
    return true;
};

export const NOTE_TABLE_RADIUS = 1;
export const MAX_NOTE_TABLE_ROWS = 11;
export const MAX_NOTE_TABLE_COLUMNS = 5;

const isStruck = (text: JSONContent) => !!text.marks?.some((mark) => mark.type === 'strike');

function strikeTaskLine(line: JSONContent, checked: boolean): JSONContent {
    const texts = line.content?.filter((child) => child.type === 'text') ?? [];
    if (!texts.length || (checked ? texts.every(isStruck) : !texts.every(isStruck))) return line;
    return {
        ...line,
        content: line.content?.map((child) => {
            if (child.type !== 'text') return child;
            const marks = (child.marks ?? []).filter((mark) => mark.type !== 'strike');
            return { ...child, marks: checked ? [...marks, { type: 'strike' }] : marks };
        }),
    };
}

function strikeCheckedTasks(node: JSONContent): JSONContent {
    if (!node.content) return node;
    const isTask = node.type === 'taskItem';
    let changed = false;
    const content = node.content.map((child) => {
        const next =
            isTask && child.content && !child.content.some((leaf) => leaf.content)
                ? strikeTaskLine(child, !!node.attrs?.checked)
                : strikeCheckedTasks(child);
        changed ||= next !== child;
        return next;
    });
    return changed ? { ...node, content } : node;
}

export function noteContentForEditing(document: JSONContent): JSONContent {
    const struck = strikeCheckedTasks(document);
    const blocks = struck.content;
    return blocks?.at(-1)?.type === 'codeBlock' ? { ...struck, content: [...blocks, { type: 'paragraph' }] } : struck;
}

function selectNoteRange(state: EditorState, start: number, end: number): Transaction {
    const { doc } = state;
    const from = TextSelection.findFrom(doc.resolve(start), 1, true);
    const to = TextSelection.findFrom(doc.resolve(end), -1, true);
    const transaction = state.tr;
    if (from && to && from.from <= to.to && from.from >= start && to.to <= end) {
        transaction.setSelection(TextSelection.create(doc, from.from, to.to));
    }
    return transaction;
}

function selectNoteCell(state: EditorState): Transaction | undefined {
    const { selection } = state;
    if (selection instanceof CellSelection) return;
    const { $head } = selection;
    for (let depth = $head.depth; depth > 0; depth--) {
        const role = $head.node(depth).type.spec.tableRole;
        if (role === 'cell' || role === 'header_cell')
            return selectNoteRange(state, $head.start(depth), $head.end(depth));
    }
}

export function selectNoteSection(state: EditorState): Transaction | undefined {
    const cell = selectNoteCell(state);
    if (cell) return cell;
    const { doc, selection } = state;
    const cursor =
        selection instanceof NodeSelection && selection.node.type.name === 'horizontalRule'
            ? selection.from
            : selection.head;
    let hasDivider = false;
    let start = 0;
    let end = doc.content.size;
    doc.descendants((node, position) => {
        if (node.type.name !== 'horizontalRule') return;
        hasDivider = true;
        if (position <= cursor) start = position + node.nodeSize;
        else end = Math.min(end, position);
    });
    if (!hasDivider) return;
    return selectNoteRange(state, start, end);
}

export function forEachSelectedCellBlock(
    transaction: Transaction,
    visit: (node: Node, position: number) => boolean | void,
): boolean {
    const { selection } = transaction;
    if (!(selection instanceof CellSelection)) return false;
    selection.forEachCell((cell, position) => {
        transaction.doc.nodesBetween(position + 1, position + cell.nodeSize - 1, visit);
    });
    return true;
}

export function alignCurrentNoteBlock(transaction: Transaction, alignment: NoteAlignment) {
    const alignBlock = (node: Node, position: number) => {
        if (!node.isTextblock || !Object.hasOwn(node.attrs, 'textAlign')) return;
        if (node.attrs.textAlign !== alignment) {
            transaction.setNodeMarkup(position, undefined, { ...node.attrs, textAlign: alignment });
        }
        return false;
    };
    if (forEachSelectedCellBlock(transaction, alignBlock)) return;
    const { $head } = transaction.selection;
    if ($head.depth) alignBlock($head.parent, $head.before());
}

function isNewNode(prior: MapResult, before: Node): boolean {
    if (prior.deleted || prior.deletedAfter) return true;
    return !before.nodeAt(prior.pos)?.isTextblock;
}

export function alignNewNoteBlocks(
    transactions: readonly Transaction[],
    state: EditorState,
    alignment: NoteAlignment,
    previousState?: EditorState,
    keepAlignment?: (node: Node) => boolean,
) {
    const before = previousState?.doc ?? transactions[0]?.before;
    if (!before || !transactions.some((transaction) => transaction.docChanged)) return null;
    if (
        transactions.some(
            (transaction) => transaction.getMeta('uiEvent') === 'drop' || isHistoryTransaction(transaction),
        )
    )
        return null;
    const mapping = new Mapping();
    for (const transaction of transactions) mapping.appendMapping(transaction.mapping);
    const previous = mapping.invert();
    const update = state.tr;
    state.doc.descendants((node, position) => {
        if (!node.isTextblock || !Object.hasOwn(node.attrs, 'textAlign')) return;
        if (node.attrs.textAlign === alignment || keepAlignment?.(node)) return false;
        const isNewLine = node.content.size
            ? previous.mapResult(position + 1, 1).deletedAfter &&
              previous.mapResult(position + 1 + node.content.size, -1).deletedBefore
            : isNewNode(previous.mapResult(position, 1), before);
        const isEmptiedNote =
            before.childCount > 1 && state.doc.childCount === 1 && !node.content.size && position === 0;
        if (isNewLine || isEmptiedNote)
            update.setNodeMarkup(position, undefined, { ...node.attrs, textAlign: alignment });
        return false;
    });
    return update.docChanged ? update : null;
}

export function removeEmptyMiddleOrderedItem(state: EditorState): Transaction | null {
    const { selection } = state;
    if (!(selection instanceof TextSelection) || !selection.empty) return null;
    const { $cursor } = selection;
    if (!$cursor || $cursor.depth < 3 || $cursor.parent.type.name !== 'paragraph' || $cursor.parent.content.size)
        return null;

    const itemDepth = $cursor.depth - 1;
    const item = $cursor.node(itemDepth);
    const list = $cursor.node(itemDepth - 1);
    const index = $cursor.index(itemDepth - 1);
    if (
        item.type.name !== 'listItem' ||
        item.childCount !== 1 ||
        list.type.name !== 'orderedList' ||
        index === 0 ||
        index === list.childCount - 1
    )
        return null;

    const from = $cursor.before(itemDepth);
    const removal = state.tr.delete(from, $cursor.after(itemDepth));
    return removal.setSelection(Selection.near(removal.doc.resolve(from), 1)).scrollIntoView();
}

export function continueOrderedNoteLists(
    transactions: readonly Transaction[],
    previous: EditorState,
    state: EditorState,
): Transaction | null {
    if (!transactions.some((tr) => tr.docChanged) || state.doc.content.size >= previous.doc.content.size) return null;
    if (transactions.some((tr) => tr.getMeta('uiEvent') === 'paste' || isHistoryTransaction(tr))) return null;
    const cursor = previous.selection.$head;
    let depth = cursor.depth;
    while (depth > 0 && cursor.node(depth).type.name !== 'orderedList') depth--;
    if (depth === 0) return null;
    const mapping = new Mapping();
    for (const transaction of transactions) mapping.appendMapping(transaction.mapping);
    const listStart = mapping.map(cursor.before(depth), -1);
    const listEnd = mapping.map(cursor.after(depth), 1);

    const update = state.tr;
    const gaps: { from: number; to: number }[] = [];
    const collect = (container: Node, start: number) => {
        let previousListEnd: number | null = null;
        container.forEach((child, offset) => {
            const pos = start + offset;
            if (child.type.name === 'orderedList') {
                if (previousListEnd !== null && previousListEnd > listStart && pos < listEnd)
                    gaps.push({ from: previousListEnd, to: pos });
                previousListEnd = pos + child.nodeSize;
            } else if (child.type.name !== 'paragraph' || child.content.size > 0 || child.attrs.indent) {
                previousListEnd = null;
            }
            if (!child.isLeaf && !child.isTextblock) collect(child, pos + 1);
        });
    };
    collect(state.doc, 0);
    for (const { from, to } of gaps.sort((a, b) => b.from - a.from)) {
        if (from < to) update.delete(from, to);
        if (canJoin(update.doc, from)) update.join(from);
    }
    return update.docChanged ? update : null;
}

const LIST_ITEM_BLOCKS = new Set(['paragraph', 'bulletList', 'orderedList', 'taskList']);

const LIST_ITEMS = new Set(['listItem', 'taskItem']);

const isInsideNoteListItem = ($pos: ResolvedPos): boolean => {
    for (let depth = $pos.depth; depth > 0; depth--) if (LIST_ITEMS.has($pos.node(depth).type.name)) return true;
    return false;
};

const unsupportedBlockAsParagraphs = (node: Node): Node[] => {
    const { schema } = node.type;
    const code = node.type.name === 'codeBlock' ? [schema.marks.code.create()] : [];
    const text = node.textBetween(0, node.content.size, '\n', (leaf) => (leaf.type.name === 'hardBreak' ? '\n' : ''));
    return text.split('\n').map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line, code) : null));
};

export function fitPastedListBlocks(slice: Slice, $from: ResolvedPos): Slice {
    let changed = false;
    const fit = (fragment: Fragment, inListItem: boolean): Fragment => {
        const nodes: Node[] = [];
        fragment.forEach((node) => {
            if (inListItem && node.isBlock && !LIST_ITEM_BLOCKS.has(node.type.name)) {
                changed = true;
                nodes.push(...unsupportedBlockAsParagraphs(node));
            } else if (node.isLeaf || node.isTextblock) {
                nodes.push(node);
            } else {
                nodes.push(node.copy(fit(node.content, LIST_ITEMS.has(node.type.name))));
            }
        });
        return Fragment.from(nodes);
    };
    const content = fit(slice.content, isInsideNoteListItem($from));
    if (!changed) return slice;
    const open = Slice.maxOpen(content);
    return new Slice(content, Math.min(slice.openStart, open.openStart), Math.min(slice.openEnd, open.openEnd));
}

export function countUnsupportedNoteListBlocks(document: Node): number {
    let unsupported = 0;
    document.descendants((node) => {
        if (node.type.name !== 'listItem' && node.type.name !== 'taskItem') return;
        node.forEach((child) => {
            if (!LIST_ITEM_BLOCKS.has(child.type.name)) unsupported++;
        });
    });
    return unsupported;
}

export function countOversizedTableRowsAndColumns(document: Node): number {
    let overflow = 0;
    document.descendants((node) => {
        if (node.type.name !== 'table') return;
        const { height, width } = TableMap.get(node);
        overflow += Math.max(0, height - MAX_NOTE_TABLE_ROWS) + Math.max(0, width - MAX_NOTE_TABLE_COLUMNS);
    });
    return overflow;
}

const noteUrlScheme = (value: string): string | null | undefined => {
    if (!value || [...value].some((character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127))
        return null;
    const scheme = /^([a-z][a-z\d+.-]*):/i.exec(value)?.[1]?.toLowerCase();
    if (scheme === undefined && /^[^/#?]*:/.test(value)) return null;
    return scheme;
};

const SAFE_LINK_SCHEMES = ['http', 'https', 'mailto', 'tel', 'irc', 'ircs', 'xmpp'];
const SAFE_IMAGE_SCHEMES = ['http', 'https'];

const isSafeNoteUrl = (value: string, schemes: readonly string[]): boolean => {
    const scheme = noteUrlScheme(value);
    return scheme !== null && (scheme === undefined || schemes.includes(scheme));
};

export const isSafeNoteLink = (value: string): boolean => isSafeNoteUrl(value, SAFE_LINK_SCHEMES);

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

export const isSafeNoteImage = (value: string): boolean => isSafeNoteUrl(value, SAFE_IMAGE_SCHEMES);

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
    const smallestCell = '{"type":"tableCell","content":[{"type":"paragraph"}]}';
    if (
        width > MAX_NOTE_TABLE_COLUMNS ||
        rows.length > MAX_NOTE_TABLE_ROWS ||
        width * rows.length * smallestCell.length > NOTE_MAX_LENGTH
    )
        return null;
    if (rows.length === 1) rows.push([]);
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
    const { table, top, bottom, left, right, map } = selectedRect(editor.state);
    const removesHeader = top === 0 && table.firstChild?.firstChild?.type.name === 'tableHeader';
    return {
        canAppendRow: map.height < MAX_NOTE_TABLE_ROWS,
        canAppendColumn: map.width < MAX_NOTE_TABLE_COLUMNS,
        canRemoveRow: !removesHeader && map.height - (bottom - top) >= 2,
        canRemoveColumn: map.width - (right - left) >= 1,
    };
}

export const noteEditorSx = {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    WebkitTextSizeAdjust: '100%',
    textSizeAdjust: '100%',
    '&[data-note-empty] .tiptap > p:nth-of-type(1)': {
        position: 'relative',
        textAlign: 'var(--note-new-block-alignment) !important',
        direction: 'var(--note-new-block-direction)',
        '&::before': {
            content: '"Take a note..."',
            position: 'absolute',
            inset: 0,
            direction: 'ltr',
            unicodeBidi: 'isolate',
            color: 'action.disabled',
            pointerEvents: 'none',
        },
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
        '& [style*="text-align: right"]': {
            direction: 'rtl',
        },
        '& [style*="text-align: center"], & [style*="text-align: justify"]': { direction: 'ltr' },
        '& p': { mt: 0, mb: 0.5 },
        position: 'relative',
        '& ul, & ol': { paddingInline: '20px', mt: 0, mb: 0.5 },
        '& li': { mb: 0.25, direction: 'var(--note-text-direction)' },
        '& li:has(> [style*="text-align:"]:nth-of-type(1), > div > [style*="text-align:"]:nth-of-type(1))': {
            direction: 'ltr',
        },
        '& li:has(> [style*="text-align: right"]:nth-of-type(1), > div > [style*="text-align: right"]:nth-of-type(1))':
            {
                direction: 'rtl',
            },
        '& li:has(> p:nth-of-type(1) > br.ProseMirror-trailingBreak:only-child)': {
            direction: 'var(--note-new-block-direction)',
        },
        '& li p': { m: 0 },
        '& ul[data-type="taskList"]': { listStyle: 'none', paddingInline: 0 },
        '& [data-note-task]': { display: 'flex', alignItems: 'flex-start', gap: 0.75 },
        '& [data-note-task]:has(> [data-node-view-content] > [data-node-view-content-react] > [style*="text-align:"]:nth-of-type(1))':
            {
                direction: 'ltr',
            },
        '& [data-note-task]:has(> [data-node-view-content] > [data-node-view-content-react] > [style*="text-align: right"]:nth-of-type(1))':
            {
                direction: 'rtl',
            },
        '& [data-note-task]:has(> [data-node-view-content] > [data-node-view-content-react] > p:nth-of-type(1) > br.ProseMirror-trailingBreak:only-child)':
            {
                direction: 'var(--note-new-block-direction)',
            },
        '& [data-note-task] > label': {
            flex: '0 0 auto',
            userSelect: 'none',
            display: 'flex',
            alignItems: 'center',
            minHeight: '1.5em',
            marginTop: 'calc((1lh - 1.5em) / 2)',
        },
        '& [data-note-task] > [data-node-view-content]': { flex: 1, minWidth: 0 },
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
        ...SYNTAX_COLORS_SX,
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
        '& a[data-underline="false"]': { textDecoration: 'none' },
        '& img': { maxWidth: '100%', height: 'auto', ...PROTECTED_IMAGE_STYLE },
        '& mark': { bgcolor: 'primary.main', color: 'primary.contrastText', px: 0.25, borderRadius: '2px' },
        '& .tableWrapper': {
            direction: 'ltr',
            display: 'flex',
            flexDirection: 'column',
            maxWidth: '100%',
            overflowX: 'auto',
            my: 1,
        },
        '& table': {
            direction: 'ltr',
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
            direction: 'var(--note-text-direction)',
            borderRight: '1px solid',
            borderBottom: '1px solid',
            borderColor: 'divider',
            px: 0.75,
            py: 0.5,
            verticalAlign: 'top',
            position: 'relative',
            minWidth: '1em',
        },
        '& tr > :last-child': { borderRight: 0 },
        '& tbody > tr:last-child > *': { borderBottom: 0 },
        '& th': { bgcolor: 'action.hover', fontWeight: 700 },
        '& .selectedCell::after': {
            content: '""',
            position: 'absolute',
            inset: 0,
            bgcolor: 'var(--app-selection)',
            pointerEvents: 'none',
        },
        '& .ProseMirror-selectednode': { outline: '2px solid', outlineColor: 'primary.main' },
        '& :is(p, h1, h2, h3, h4, h5, h6):has(> br.ProseMirror-trailingBreak:only-child)': {
            textAlign: 'var(--note-new-block-alignment) !important',
        },
        '& .ProseMirror-gapcursor': {
            position: 'static',
            height: '1lh',
            textAlign: 'var(--note-new-block-alignment)',
            mb: 0.5,
            '&::after': {
                position: 'static',
                display: 'inline-block',
                verticalAlign: 'middle',
                width: 0,
                height: '1em',
                borderTop: 'none',
                borderLeft: '1px solid',
                borderColor: 'text.primary',
            },
        },
    },
} as const;
