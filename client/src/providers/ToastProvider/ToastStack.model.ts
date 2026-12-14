import type { QueueItem } from './ToastStack.types';

const toastTtl = Number(import.meta.env.VITE_TOAST_TTL);

export const TOAST_DELAY_MS = Number.isFinite(toastTtl) && toastTtl > 0 ? toastTtl : 15_000;
export const TOAST_EXIT_MS = 220;

export const getToastChannels = (queue: readonly QueueItem[]) => [
    queue.filter((item) => item.undo),
    queue.filter((item) => !item.undo),
];

export const toastClearance = (count: number, rowHeight: number) => (count > 0 ? rowHeight : 0);
