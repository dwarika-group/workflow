import { useEffect } from 'react';

export const SELECTABLE_TEXT_SELECTOR = '[data-selectable-text]';
export const selectableTextSx = { userSelect: 'text', WebkitUserSelect: 'text', cursor: 'text' } as const;

const selectableTextFor = (node: Node | null): Element | null => {
    const element = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement;
    return element?.closest(SELECTABLE_TEXT_SELECTOR) ?? null;
};

export function selectActiveText(event: KeyboardEvent, document: Document) {
    if (
        event.defaultPrevented ||
        (!event.metaKey && !event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.key.toLowerCase() !== 'a'
    ) {
        return;
    }

    if (document.activeElement?.closest('input, textarea, select, [contenteditable], [role="dialog"]')) return;

    const selection = document.getSelection();
    if (!selection || selection.isCollapsed) return;

    const text = selectableTextFor(selection.anchorNode);
    if (!text || text !== selectableTextFor(selection.focusNode)) return;

    event.preventDefault();
    selection.selectAllChildren(text);
}

export function useSelectableText(enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;

        const handleKeyDown = (event: KeyboardEvent) => selectActiveText(event, document);
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [enabled]);
}
