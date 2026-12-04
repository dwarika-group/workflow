const undoDelay = Number(import.meta.env.VITE_UNDO_DELAY);

export const TOAST_DELAY_MS = Number.isFinite(undoDelay) && undoDelay > 0 ? undoDelay : 15_000;
export const TOAST_EXIT_MS = 220;
