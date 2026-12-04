import { useRef } from 'react';
import type { DragEventHandler, PointerEventHandler } from 'react';
import { SELECTABLE_TEXT_SELECTOR } from 'hooks/useSelectableText';

const DRAG_THRESHOLD = 4;
const interactiveSelector = [
    'button',
    'a',
    'input',
    'select',
    'textarea',
    '[contenteditable]',
    '[role="button"]',
    '[role="combobox"]',
    '[role="listbox"]',
    '[role="option"]',
    '.MuiFormControl-root',
    'span:has(> button, > span > button)',
    '[data-timeline-no-drag]',
    '[data-fields-scrollable="false"]',
    SELECTABLE_TEXT_SELECTOR,
].join(', ');

interface DragState {
    pointerId: number;
    x: number;
    y: number;
    left: number;
    top: number;
    canScrollX: boolean;
    canScrollY: boolean;
    moved: boolean;
}

export const timelineDragScrollSx = {
    '@media (any-pointer: fine)': {
        cursor: 'grab',
        '&[data-timeline-dragging], & [data-timeline-dragging]': { cursor: 'grabbing' },
    },
} as const;

export function useTimelineDragScroll(axis: 'x' | 'y' | 'both') {
    const dragRef = useRef<DragState | null>(null);

    const onPointerDown: PointerEventHandler<HTMLDivElement> = (event) => {
        const { currentTarget: element, target } = event;
        if (
            event.defaultPrevented ||
            event.pointerType !== 'mouse' ||
            event.button !== 0 ||
            dragRef.current ||
            !(target instanceof Element) ||
            !element.contains(target) ||
            target.closest(interactiveSelector)
        ) {
            return;
        }
        const canScrollX = axis !== 'y' && element.scrollWidth > element.clientWidth;
        const canScrollY = axis !== 'x' && element.scrollHeight > element.clientHeight;
        if (!canScrollX && !canScrollY) return;

        dragRef.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            left: element.scrollLeft,
            top: element.scrollTop,
            canScrollX,
            canScrollY,
            moved: false,
        };
        element.setPointerCapture(event.pointerId);
        event.stopPropagation();
    };

    const onPointerMove: PointerEventHandler<HTMLDivElement> = (event) => {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const deltaX = drag.canScrollX ? event.clientX - drag.x : 0;
        const deltaY = drag.canScrollY ? event.clientY - drag.y : 0;
        if (!drag.moved) {
            if (Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD) return;
            drag.moved = true;
            event.currentTarget.setAttribute('data-timeline-dragging', '');
        }
        if (drag.canScrollX) event.currentTarget.scrollLeft = drag.left - deltaX;
        if (drag.canScrollY) event.currentTarget.scrollTop = drag.top - deltaY;
    };

    const onLostPointerCapture: PointerEventHandler<HTMLDivElement> = (event) => {
        if (dragRef.current?.pointerId !== event.pointerId) return;
        dragRef.current = null;
        event.currentTarget.removeAttribute('data-timeline-dragging');
    };

    const onDragStart: DragEventHandler<HTMLDivElement> = (event) => {
        if (dragRef.current) event.preventDefault();
    };

    return { onPointerDown, onPointerMove, onLostPointerCapture, onDragStart };
}
