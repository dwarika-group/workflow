import { Extension } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { common, createLowlight } from 'lowlight';

const lowlight = createLowlight(common);
const AUTO_DETECT_CHARS = 2048;

interface SyntaxToken {
    from: number;
    to: number;
    className: string;
}

export function highlightNoteCode(text: string, language?: string): SyntaxToken[] {
    if (!text.trim()) return [];

    const sample = text.slice(0, AUTO_DETECT_CHARS);
    const explicitLanguage = language && lowlight.registered(language) ? language : undefined;
    const markupLanguage = /^\s*<(?:[!?]|\/?[A-Za-z_][\w:.-]*(?=[\s/>]))/.test(sample) ? 'xml' : undefined;
    const preferredLanguage = explicitLanguage ?? markupLanguage;
    const detected = preferredLanguage ? null : lowlight.highlightAuto(sample);
    const selectedLanguage = preferredLanguage ?? detected?.data?.language;
    if (!selectedLanguage) return [];
    const tree = detected && sample === text ? detected : lowlight.highlight(selectedLanguage, text);

    const tokens: SyntaxToken[] = [];
    let offset = 0;
    const visit = (children: typeof tree.children, classes: string[]) => {
        for (const child of children) {
            if (child.type === 'text') {
                if (classes.length && child.value.length) {
                    tokens.push({ from: offset, to: offset + child.value.length, className: classes.join(' ') });
                }
                offset += child.value.length;
            } else if (child.type === 'element') {
                const className = child.properties.className;
                visit(child.children, Array.isArray(className) ? [...classes, ...className.map(String)] : classes);
            }
        }
    };
    visit(tree.children, []);
    return tokens;
}

const key = new PluginKey<DecorationSet>('noteSyntaxHighlighting');

export const NoteSyntaxHighlighting = Extension.create({
    name: 'noteSyntaxHighlighting',
    addProseMirrorPlugins() {
        const cachedTokens = new WeakMap<Node, SyntaxToken[]>();
        const buildDecorations = (doc: Node) => {
            const decorations: Decoration[] = [];
            doc.descendants((node, position) => {
                const block = node.type.name === 'codeBlock';
                const inline = node.isText && node.marks.some((mark) => mark.type.name === 'code');
                if (!block && !inline) return;

                let tokens = cachedTokens.get(node);
                if (!tokens) {
                    tokens = highlightNoteCode(
                        node.textContent,
                        block ? (node.attrs.language ?? undefined) : undefined,
                    );
                    cachedTokens.set(node, tokens);
                }
                const start = position + (block ? 1 : 0);
                for (const { from, to, className } of tokens) {
                    decorations.push(Decoration.inline(start + from, start + to, { class: className }));
                }
                return false;
            });
            return DecorationSet.create(doc, decorations);
        };

        return [
            new Plugin({
                key,
                state: {
                    init: (_, { doc }) => buildDecorations(doc),
                    apply: (tr, decorations) => (tr.docChanged ? buildDecorations(tr.doc) : decorations),
                },
                props: { decorations: (state) => key.getState(state) },
            }),
        ];
    },
});
