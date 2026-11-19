import type { JSONContent } from '@tiptap/core';
import type { Element, RootContent } from 'hast';
import { loadMarkdownTree } from 'components/MarkdownEditor/markdownClient';
import { isSafeNoteImage, isSafeNoteLink } from './NoteEditor.model';
import { emptyNoteDocument, normalizeNoteDocument } from './noteDocument';

type Mark = NonNullable<JSONContent['marks']>[number];
const INLINE_MARKS: Record<string, string> = {
    strong: 'bold',
    b: 'bold',
    em: 'italic',
    i: 'italic',
    u: 'underline',
    del: 'strike',
    s: 'strike',
    code: 'code',
    mark: 'highlight',
    sup: 'superscript',
    sub: 'subscript',
};
const BLOCK_TAGS = new Set([
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'ul',
    'ol',
    'pre',
    'hr',
    'table',
    'div',
    'section',
    'article',
    'aside',
    'details',
    'summary',
    'dl',
    'dt',
    'dd',
    'figure',
    'figcaption',
]);

function inlineMark(node: Element): Mark | undefined {
    const type = Object.hasOwn(INLINE_MARKS, node.tagName) && INLINE_MARKS[node.tagName];
    if (type) return { type };
    const { href, title } = node.properties;
    if (node.tagName === 'a' && typeof href === 'string' && isSafeNoteLink(href)) {
        return { type: 'link', attrs: { href, title: typeof title === 'string' ? title : null } };
    }
}

function inline(nodes: RootContent[], skip?: Element): JSONContent[] {
    const output: JSONContent[] = [];
    const trimEnd = () => {
        const last = output.at(-1);
        if (last?.type === 'text' && last.text?.endsWith(' ') && !last.marks?.some((mark) => mark.type === 'code')) {
            last.text = last.text.slice(0, -1);
            if (!last.text) output.pop();
        }
    };

    function visit(children: RootContent[], marks: Mark[]) {
        for (const node of children) {
            if (node === skip) continue;
            if (node.type === 'text') {
                if (marks.some((mark) => mark.type === 'code')) {
                    if (node.value) output.push({ type: 'text', text: node.value, marks });
                    continue;
                }
                let text = node.value.replace(/[ \t\n\f\r]+/g, ' ');
                const last = output.at(-1);
                if (!last || last.type === 'hardBreak' || last.text?.endsWith(' ')) text = text.replace(/^ /, '');
                if (text) output.push({ type: 'text', text, marks });
            } else if (node.type === 'element') {
                if (node.tagName === 'br') {
                    trimEnd();
                    output.push({ type: 'hardBreak', marks });
                } else if (node.tagName === 'img') {
                    const { src, alt, title, width, height } = node.properties;
                    if (typeof src === 'string' && isSafeNoteImage(src)) {
                        output.push({ type: 'image', attrs: { src, alt, title, width, height }, marks });
                    } else if (typeof alt === 'string' && alt) {
                        visit([{ type: 'text', value: alt }], marks);
                    }
                } else if (node.tagName === 'input' && node.properties.type === 'checkbox') {
                    visit([{ type: 'text', value: node.properties.checked ? '☑' : '☐' }], marks);
                } else {
                    const mark = inlineMark(node);
                    // StarterKit's inline code excludes every other mark.
                    if (!mark || marks.some((active) => active.type === 'code')) visit(node.children, marks);
                    else if (mark.type === 'code') visit(node.children, [mark]);
                    else visit(node.children, [...marks.filter((active) => active.type !== mark.type), mark]);
                }
            }
        }
    }
    visit(nodes, []);
    trimEnd();
    return output;
}

function firstCheckbox(item: Element): Element | undefined {
    const first = item.children.find((node) => node.type === 'element' || (node.type === 'text' && node.value.trim()));
    if (first?.type !== 'element') return;
    if (first.tagName === 'p') return firstCheckbox(first);
    if (first.tagName === 'input' && first.properties.type === 'checkbox') return first;
}

function lists(list: Element): JSONContent[] {
    const result: JSONContent[] = [];
    const start = Number(list.properties.start ?? 1);
    const items = list.children.filter((node): node is Element => node.type === 'element' && node.tagName === 'li');
    for (const [index, item] of items.entries()) {
        const checkbox = firstCheckbox(item);
        const type = checkbox ? 'taskList' : list.tagName === 'ol' ? 'orderedList' : 'bulletList';
        let group = result.at(-1);
        if (group?.type !== type) {
            const attrs =
                type === 'orderedList' ? { start: start + index, type: list.properties.type ?? null } : undefined;
            group = { type, attrs, content: [] };
            result.push(group);
        }
        const content = blocks(item.children, checkbox);
        if (content[0]?.type !== 'paragraph') content.unshift({ type: 'paragraph' });
        group.content!.push(
            checkbox
                ? { type: 'taskItem', attrs: { checked: !!checkbox.properties.checked }, content }
                : { type: 'listItem', content },
        );
    }
    return result;
}

function tableRows(node: Element): JSONContent[] {
    const output: JSONContent[] = [];
    for (const row of node.children) {
        if (row.type !== 'element') continue;
        if (['thead', 'tbody', 'tfoot'].includes(row.tagName)) {
            output.push(...tableRows(row));
        } else if (row.tagName === 'tr') {
            const cells = row.children.filter(
                (cell): cell is Element => cell.type === 'element' && ['td', 'th'].includes(cell.tagName),
            );
            output.push({
                type: 'tableRow',
                content: cells.map((cell) => {
                    const { align, colSpan, rowSpan } = cell.properties;
                    const content = blocks(cell.children);
                    return {
                        type: cell.tagName === 'th' ? 'tableHeader' : 'tableCell',
                        attrs: {
                            align: ['left', 'right', 'center'].includes(String(align)) ? align : null,
                            colspan: Number(colSpan) || 1,
                            rowspan: Number(rowSpan) || 1,
                        },
                        content: content.length ? content : [{ type: 'paragraph' }],
                    };
                }),
            });
        }
    }
    return output;
}

function textOf(node: RootContent): string {
    if (node.type === 'text') return node.value;
    return node.type === 'element' ? node.children.map(textOf).join('') : '';
}

function blocks(nodes: RootContent[], skip?: Element): JSONContent[] {
    const result: JSONContent[] = [];
    let pending: RootContent[] = [];
    const flush = () => {
        const content = inline(pending, skip);
        if (content.length) result.push({ type: 'paragraph', content });
        pending = [];
    };
    for (const node of nodes) {
        if (node.type !== 'element' || !BLOCK_TAGS.has(node.tagName)) {
            pending.push(node);
            continue;
        }
        flush();
        const tag = node.tagName;
        if (tag === 'p') result.push({ type: 'paragraph', content: inline(node.children, skip) });
        else if (/^h[1-6]$/.test(tag)) {
            result.push({ type: 'heading', attrs: { level: Number(tag[1]) }, content: inline(node.children) });
        } else if (tag === 'blockquote') {
            const content = blocks(node.children);
            result.push({ type: 'blockquote', content: content.length ? content : [{ type: 'paragraph' }] });
        } else if (tag === 'ul' || tag === 'ol') result.push(...lists(node));
        else if (tag === 'pre') {
            const code = node.children.find(
                (child): child is Element => child.type === 'element' && child.tagName === 'code',
            );
            const classes = code?.properties.className;
            const language = Array.isArray(classes)
                ? classes.find((name) => String(name).startsWith('language-'))
                : null;
            const text = textOf(node).replace(/\n$/, '');
            result.push({
                type: 'codeBlock',
                attrs: { language: language ? String(language).slice('language-'.length) : null },
                content: text ? [{ type: 'text', text }] : [],
            });
        } else if (tag === 'hr') result.push({ type: 'horizontalRule' });
        else if (tag === 'table') {
            const caption = node.children.find(
                (child): child is Element => child.type === 'element' && child.tagName === 'caption',
            );
            if (caption) result.push(...blocks(caption.children));
            const rows = tableRows(node);
            if (rows.length) result.push({ type: 'table', content: rows });
        } else result.push(...blocks(node.children));
    }
    flush();
    return result;
}

function literalDocument(source: string): JSONContent {
    return { type: 'doc', content: [{ type: 'codeBlock', content: [{ type: 'text', text: source }] }] };
}

function looksLikeJson(source: string): boolean {
    if (/^\s*\{\s*"/.test(source)) return true;
    if (!/^\s*[[{]/.test(source)) return false;
    try {
        JSON.parse(source);
        return true;
    } catch {
        return false;
    }
}

/** Import for display. Only an edit writes the new storage format. */
export async function importLegacyNote(source: string): Promise<JSONContent> {
    if (!source) return emptyNoteDocument();
    if (looksLikeJson(source)) return literalDocument(source);
    try {
        const tree = await loadMarkdownTree(source);
        const content = blocks(tree.children);
        return content.length ? normalizeNoteDocument({ type: 'doc', content }) : emptyNoteDocument();
    } catch {
        return literalDocument(source);
    }
}
