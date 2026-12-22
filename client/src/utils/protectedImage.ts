import type { DragEvent, MouseEvent } from 'react';

const prevent = (event: DragEvent | MouseEvent) => event.preventDefault();

/** Blocks dragging, selecting, the context menu and the iOS Haptic Touch preview on an image. */
export const PROTECTED_IMAGE_STYLE = {
    userSelect: 'none',
    WebkitUserSelect: 'none',
    WebkitUserDrag: 'none',
    WebkitTouchCallout: 'none',
} as const;

export const PROTECTED_IMAGE_PROPS = {
    draggable: false,
    onDragStart: prevent,
    onContextMenu: prevent,
} as const;
