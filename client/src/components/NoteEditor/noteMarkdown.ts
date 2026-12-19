import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import type { JSONContent } from '@tiptap/core';
import { Fragment, Mark, Slice } from '@tiptap/pm/model';
import type { Node, Schema } from '@tiptap/pm/model';
import type { Nodes, PhrasingContent, RootContent, Table } from 'mdast';
import { isSafeNoteImage, MAX_NOTE_TABLE_COLUMNS, MAX_NOTE_TABLE_ROWS, normalizeNoteLink } from './NoteEditor.model';
import type { NoteAlignment } from './NoteEditor.model';

type MarkJSON = NonNullable<JSONContent['marks']>[number];

// Single tildes are left for subscript (`H~2~O`); GFM strikethrough still uses `~~`.
const parser = unified().use(remarkParse).use(remarkGfm, { singleTilde: false });

const MAX_INDENT = 8;
const INDENT_WIDTH = 4;

const BLOCK_SYNTAX = [
    /^ {0,3}#{1,6}\s+\S/,
    /^\s*(?:[-*+]|\d{1,9}[.)])\s+\S/,
    /^ {0,3}>/,
    /^ {0,3}(?:```|~~~)/,
    /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/,
    /^ {0,3}<(?:p|div|center|h[1-6])\b[^>]*>/i,
];
const TABLE_DIVIDER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/;
const INLINE_SYNTAX = [
    /\*\*[^*\n]+\*\*/,
    /__[^_\n]+__/,
    /(?:^|[^*\w])\*[^*\s](?:[^*\n]*[^*\s])?\*(?![*\w])/m,
    /(?:^|[^_\w])_[^_\s](?:[^_\n]*[^_\s])?_(?![_\w])/m,
    /~~[^~\n]+~~/,
    /`[^`\n]+`/,
    /!?\[[^\]\n]+\]\([^)\s]+\)/,
    /==[^=\s](?:[^=\n]*[^=\s])?==/,
    /\+\+[^+\s](?:[^+\n]*[^+\s])?\+\+/,
    /\^[^\s^]+\^/,
    /~[^\s~]+~/,
    /<\/?(?:u|ins|mark|sup|sub|b|strong|i|em|s|del|strike)>|<br\s*\/?>/i,
];

/** Syntax beyond CommonMark/GFM for the toolbar's marks that Markdown has no standard form for. */
const EXTRA_MARKS = /==([^=\s](?:[^=\n]*[^=\s])?)==|\+\+([^+\s](?:[^+\n]*[^+\s])?)\+\+|\^([^\s^]+)\^|~([^\s~]+)~/g;
const EXTRA_MARK_TYPES = ['highlight', 'underline', 'superscript', 'subscript'];

const HTML_MARKS: Record<string, string> = {
    u: 'underline',
    ins: 'underline',
    mark: 'highlight',
    sup: 'superscript',
    sub: 'subscript',
    b: 'bold',
    strong: 'bold',
    i: 'italic',
    em: 'italic',
    s: 'strike',
    del: 'strike',
    strike: 'strike',
};
const HTML_INLINE_TAG = /^<(\/?)([a-z]+)\s*>$/i;
const HTML_BREAK = /^<br\s*\/?>$/i;
const HTML_ELEMENT = /^\s*<(p|div|center|h[1-6])\b([^>]*)>([\s\S]*?)<\/\1>\s*$/i;
const HTML_OPEN = /^\s*<(p|div|center)\b([^>]*)>\s*$/i;
const HTML_CLOSE = /^\s*<\/(p|div|center)>\s*$/i;
const ALIGNMENTS = new Set<NoteAlignment>(['left', 'center', 'right', 'justify']);

const alignedPastes = new WeakSet<Node>();

/** Whether this block came from a Markdown paste that set its own alignment, which a paste should keep. */
export const hasPastedAlignment = (node: Node) => alignedPastes.has(node);

export function looksLikeMarkdown(text: string): boolean {
    const lines = text.split(/\r\n?|\n/);
    const hasBlock = lines.some((line) => BLOCK_SYNTAX.some((pattern) => pattern.test(line)));
    const hasTable = lines.some(
        (line, index) => index > 0 && TABLE_DIVIDER.test(line) && lines[index - 1].includes('|'),
    );
    return hasBlock || hasTable || INLINE_SYNTAX.some((pattern) => pattern.test(text));
}

function plainText(value: string, marks: MarkJSON[]): JSONContent[] {
    const nodes: JSONContent[] = [];
    value.split('\n').forEach((line, index) => {
        if (index > 0) nodes.push({ type: 'hardBreak' });
        if (line) nodes.push({ type: 'text', text: line, ...(marks.length && { marks }) });
    });
    return nodes;
}

function textNodes(value: string, marks: MarkJSON[]): JSONContent[] {
    const nodes: JSONContent[] = [];
    let last = 0;
    for (const match of value.matchAll(EXTRA_MARKS)) {
        const group = match.slice(1).findIndex((part) => part !== undefined);
        nodes.push(...plainText(value.slice(last, match.index), marks));
        nodes.push(...textNodes(match[group + 1], [...marks, { type: EXTRA_MARK_TYPES[group] }]));
        last = match.index + match[0].length;
    }
    nodes.push(...plainText(value.slice(last), marks));
    return nodes;
}

function inline(nodes: readonly PhrasingContent[], outer: MarkJSON[] = []): JSONContent[] {
    const open: string[] = [];
    const marks = () => [...outer, ...open.map((type) => ({ type }))];
    return nodes.flatMap((node): JSONContent[] => {
        switch (node.type) {
            case 'text':
                return textNodes(node.value, marks());
            case 'strong':
                return inline(node.children, [...marks(), { type: 'bold' }]);
            case 'emphasis':
                return inline(node.children, [...marks(), { type: 'italic' }]);
            case 'delete':
                return inline(node.children, [...marks(), { type: 'strike' }]);
            case 'inlineCode':
                return node.value ? [{ type: 'text', text: node.value, marks: [{ type: 'code' }] }] : [];
            case 'break':
                return [{ type: 'hardBreak' }];
            case 'link': {
                const href = normalizeNoteLink(node.url);
                return inline(node.children, href ? [...marks(), { type: 'link', attrs: { href } }] : marks());
            }
            case 'image':
                return isSafeNoteImage(node.url)
                    ? [{ type: 'image', attrs: { src: node.url, alt: node.alt ?? null, title: node.title ?? null } }]
                    : plainText(node.alt ?? '', marks());
            case 'html': {
                if (HTML_BREAK.test(node.value)) return [{ type: 'hardBreak' }];
                const [, closing, tag] = HTML_INLINE_TAG.exec(node.value) ?? [];
                const mark = tag && HTML_MARKS[tag.toLowerCase()];
                if (!mark) return plainText(node.value, marks());
                if (!closing) open.push(mark);
                else if (open.lastIndexOf(mark) >= 0) open.splice(open.lastIndexOf(mark), 1);
                return [];
            }
            case 'linkReference':
            case 'imageReference':
            case 'footnoteReference':
                return 'children' in node ? inline(node.children, marks()) : [];
            default:
                return [];
        }
    });
}

/** Inline content of a short Markdown snippet, for places that hold one line, such as a heading. */
function inlineMarkdown(markdown: string): JSONContent[] {
    const root = parser.parse(markdown);
    if (root.children.some((child) => child.type !== 'paragraph')) return plainText(markdown, []);
    return root.children.flatMap((child) => (child.type === 'paragraph' ? inline(child.children) : []));
}

const paragraph = (content: JSONContent[], attrs?: Record<string, unknown>): JSONContent => ({
    type: 'paragraph',
    ...(attrs && { attrs }),
    ...(content.length && { content }),
});

function source(text: string, node: Nodes): string {
    const { start, end } = node.position ?? {};
    return start?.offset !== undefined && end?.offset !== undefined ? text.slice(start.offset, end.offset) : '';
}

const sourceLines = (text: string, node: Nodes): JSONContent[] =>
    source(text, node)
        .split('\n')
        .map((line) => paragraph(plainText(line.trim(), [])));

function readAlignment(tag: string, attributes: string): NoteAlignment | null {
    if (tag.toLowerCase() === 'center') return 'center';
    const value = /\balign\s*=\s*["']?(\w+)/i.exec(attributes)?.[1] ?? /text-align\s*:\s*(\w+)/i.exec(attributes)?.[1];
    const alignment = value?.toLowerCase() as NoteAlignment | undefined;
    return alignment && ALIGNMENTS.has(alignment) ? alignment : null;
}

function align(content: JSONContent[], alignment: NoteAlignment | null): JSONContent[] {
    if (!alignment) return content;
    return content.map((node) =>
        ['paragraph', 'heading', 'codeBlock'].includes(node.type ?? '')
            ? { ...node, attrs: { textAlign: alignment, ...node.attrs } }
            : node.content
              ? { ...node, content: align(node.content, alignment) }
              : node,
    );
}

function table(text: string, node: Table): JSONContent[] {
    const width = node.children.reduce((widest, row) => Math.max(widest, row.children.length), 1);
    if (width > MAX_NOTE_TABLE_COLUMNS || node.children.length > MAX_NOTE_TABLE_ROWS) return sourceLines(text, node);
    return [
        {
            type: 'table',
            content: node.children.map((row, rowIndex) => ({
                type: 'tableRow',
                content: Array.from({ length: width }, (_, cellIndex) => ({
                    type: rowIndex === 0 ? 'tableHeader' : 'tableCell',
                    content: align(
                        [paragraph(inline(row.children[cellIndex]?.children ?? []))],
                        node.align?.[cellIndex] ?? null,
                    ),
                })),
            })),
        },
    ];
}

/** An indented (unfenced) code block in pasted prose is read as indented lines, since fences cover code. */
function indentedLines(text: string, node: Nodes): JSONContent[] {
    const { start, end } = node.position ?? {};
    if (!start || !end) return [];
    return text
        .split('\n')
        .slice(start.line - 1, end.line)
        .map((line) => {
            const leading = /^[ \t]*/.exec(line)![0].replace(/\t/g, ' '.repeat(INDENT_WIDTH)).length;
            const indent = Math.min(MAX_INDENT, Math.floor(leading / INDENT_WIDTH));
            return paragraph(inlineMarkdown(line.trim()), indent ? { indent } : undefined);
        });
}

function listItems(text: string, items: readonly RootContent[], task: boolean): JSONContent[] {
    return items.flatMap((item) => {
        if (item.type !== 'listItem') return [];
        const content = blocks(text, item.children);
        if (content[0]?.type !== 'paragraph') content.unshift(paragraph([]));
        return [{ type: task ? 'taskItem' : 'listItem', ...(task && { attrs: { checked: !!item.checked } }), content }];
    });
}

function htmlBlock(text: string, node: Nodes & { value: string }): JSONContent[] {
    const element = HTML_ELEMENT.exec(node.value);
    if (!element) return sourceLines(text, node);
    const [, tag, attributes, inner] = element;
    const level = /^h([1-6])$/i.exec(tag)?.[1];
    const content = level
        ? [{ type: 'heading', attrs: { level: Number(level) }, content: inlineMarkdown(inner.trim()) }]
        : markdownToNoteContent(inner.trim());
    return align(content.length ? content : [paragraph([])], readAlignment(tag, attributes));
}

function blocks(text: string, nodes: readonly RootContent[]): JSONContent[] {
    const alignments: (NoteAlignment | null)[] = [];
    return nodes.flatMap((node): JSONContent[] => {
        if (node.type === 'html') {
            const opening = HTML_OPEN.exec(node.value);
            if (opening) {
                alignments.push(readAlignment(opening[1], opening[2]));
                return [];
            }
            if (HTML_CLOSE.test(node.value)) {
                alignments.pop();
                return [];
            }
        }
        return align(block(text, node), alignments.findLast(Boolean) ?? null);
    });
}

function block(text: string, node: RootContent): JSONContent[] {
    switch (node.type) {
        case 'paragraph':
            return [paragraph(inline(node.children))];
        case 'heading':
            return [{ type: 'heading', attrs: { level: node.depth }, content: inline(node.children) }];
        case 'blockquote': {
            const content = blocks(text, node.children);
            return [{ type: 'blockquote', content: content.length ? content : [paragraph([])] }];
        }
        case 'code':
            if (!/^ {0,3}(?:```|~~~)/.test(source(text, node))) return indentedLines(text, node);
            return [
                {
                    type: 'codeBlock',
                    attrs: { language: node.lang ?? null },
                    ...(node.value && { content: [{ type: 'text', text: node.value }] }),
                },
            ];
        case 'thematicBreak':
            return [{ type: 'horizontalRule' }];
        case 'list': {
            const task = node.children.some((item) => typeof item.checked === 'boolean');
            const type = task ? 'taskList' : node.ordered ? 'orderedList' : 'bulletList';
            const start = node.ordered && !task && node.start != null && node.start !== 1 ? node.start : null;
            const attrs = start === null ? undefined : { start };
            return [{ type, ...(attrs && { attrs }), content: listItems(text, node.children, task) }];
        }
        case 'table':
            return table(text, node);
        case 'html':
            return htmlBlock(text, node);
        default:
            return [];
    }
}

export function markdownToNoteContent(text: string): JSONContent[] {
    return blocks(text, parser.parse(text).children);
}

/** Merges repeated marks and drops ones the schema says cannot sit together, so the paste stays valid. */
function fitMarks(node: JSONContent, schema: Schema): JSONContent {
    const marks = node.marks?.reduce<readonly Mark[]>(
        (set, mark) => schema.markFromJSON(mark).addToSet(set),
        Mark.none,
    );
    return {
        ...node,
        ...(marks && { marks: marks.map((mark) => mark.toJSON()) }),
        ...(node.content && { content: node.content.map((child) => fitMarks(child, schema)) }),
    };
}

/** Parses Markdown-looking plain text into a pasteable slice, or null to leave the paste to ProseMirror. */
export function pastedMarkdownSlice(text: string, schema: Schema): Slice | null {
    if (!looksLikeMarkdown(text)) return null;
    try {
        const content = markdownToNoteContent(text.replace(/\r\n?/g, '\n'));
        if (!content.length) return null;
        const fragment = Fragment.fromArray(content.map((node) => schema.nodeFromJSON(fitMarks(node, schema))));
        fragment.forEach((node) => node.check());
        fragment.descendants((node) => {
            if (node.isTextblock && node.attrs.textAlign) alignedPastes.add(node);
        });
        return fragment.childCount === 1 && fragment.firstChild!.type.name === 'paragraph'
            ? Slice.maxOpen(fragment)
            : new Slice(fragment, 0, 0);
    } catch {
        return null;
    }
}
