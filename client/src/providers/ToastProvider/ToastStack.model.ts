import type { QueueItem } from './ToastStack.types';

const undoDelay = Number(import.meta.env.VITE_UNDO_DELAY);

export const TOAST_DELAY_MS = Number.isFinite(undoDelay) && undoDelay > 0 ? undoDelay : 15_000;
export const TOAST_EXIT_MS = 220;

export const TOAST_LAYER_HEIGHT = 6;

export const getToastChannels = (queue: readonly QueueItem[]) => [
    queue.filter((item) => item.undo),
    queue.filter((item) => !item.undo),
];

export const toastClearance = (count: number, rowHeight: number) =>
    count > 0 ? rowHeight + (count - 1) * TOAST_LAYER_HEIGHT : 0;
