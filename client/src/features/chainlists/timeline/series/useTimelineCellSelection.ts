import { useEffect } from 'react';

export const TIMELINE_CELL_SELECTOR = '[data-timeline-selectable-cell]';

const selectableCellFor = (node: Node | null): Element | null => {
    const element = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement;
    return element?.closest(TIMELINE_CELL_SELECTOR) ?? null;
};

export function selectTimelineCell(event: KeyboardEvent, document: Document) {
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

    const cell = selectableCellFor(selection.anchorNode);
    if (!cell || cell !== selectableCellFor(selection.focusNode)) return;

    event.preventDefault();
    selection.selectAllChildren(cell);
}

export function useTimelineCellSelection(enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;

        const handleKeyDown = (event: KeyboardEvent) => selectTimelineCell(event, document);
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [enabled]);
}
