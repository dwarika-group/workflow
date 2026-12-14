const undoDelay = Number(import.meta.env.VITE_UNDO_DELAY);

export const TOAST_DELAY_MS = Number.isFinite(undoDelay) && undoDelay > 0 ? undoDelay : 15_000;
export const TOAST_EXIT_MS = 220;

export const VISIBLE_TOASTS = 3;
export const MAX_STACK_LAYERS = 5;
export const TOAST_LAYER_HEIGHT = 6;

export const toastClearance = (count: number, rowHeight: number) =>
    Math.min(count, VISIBLE_TOASTS) * rowHeight +
    Math.min(Math.max(0, count - VISIBLE_TOASTS), MAX_STACK_LAYERS) * TOAST_LAYER_HEIGHT;
