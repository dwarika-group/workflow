import type { ReactNode } from 'react';
import type { RootContent } from 'hast';
import type { createLowlight } from 'lowlight';

type Highlighter = ReturnType<typeof createLowlight>;

export const CODE_HIGHLIGHT_MAX = 256 * 1024;

let highlighter: Promise<Highlighter> | null = null;

export const loadHighlighter = (): Promise<Highlighter> => {
    highlighter ??= import('lowlight').then(({ all, createLowlight }) => createLowlight(all));
    return highlighter;
};

const renderNodes = (nodes: RootContent[], path: string): ReactNode[] =>
    nodes.map((node, index) => {
        if (node.type === 'text') return node.value;
        if (node.type !== 'element') return null;
        const className = node.properties.className;
        return (
            <span key={`${path}.${index}`} className={Array.isArray(className) ? className.join(' ') : undefined}>
                {renderNodes(node.children, `${path}.${index}`)}
            </span>
        );
    });

export const highlightCode = (lowlight: Highlighter, text: string, language: string): ReactNode => {
    if (text.length > CODE_HIGHLIGHT_MAX || !lowlight.registered(language)) return text;
    try {
        return renderNodes(lowlight.highlight(language, text).children, '0');
    } catch {
        return text;
    }
};
