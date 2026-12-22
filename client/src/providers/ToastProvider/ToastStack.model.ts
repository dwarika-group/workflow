import {
    APP_SPACING_PX,
    DESKTOP_DRAWER_WIDTH,
    fabGapFor,
    toastRowHeightFor,
} from 'providers/LayoutProvider/LayoutProvider.model';
import type { QueueItem } from './ToastStack.types';

const toastTtl = Number(import.meta.env.VITE_TOAST_TTL);

export const TOAST_DELAY_MS = Number.isFinite(toastTtl) && toastTtl > 0 ? toastTtl : 15_000;
export const TOAST_EXIT_MS = 220;
export const DESKTOP_TOAST_WIDTH = DESKTOP_DRAWER_WIDTH - APP_SPACING_PX * 2;
export const TOAST_MESSAGE_MAX_LINES = 5;

export const toastMessageSx = {
    flex: 1,
    minWidth: 0,
    display: '-webkit-box',
    WebkitLineClamp: TOAST_MESSAGE_MAX_LINES,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
    overflowWrap: 'anywhere',
} as const;

export const getToastChannels = (queue: readonly QueueItem[]) => [
    queue.filter((item) => item.undo),
    queue.filter((item) => !item.undo),
];

export const toastClearance = (count: number, cardHeight: number, isMobile: boolean) =>
    count > 0 ? Math.max(toastRowHeightFor(isMobile), cardHeight + fabGapFor(isMobile)) : 0;

export const toastStackClearance = (
    queue: readonly QueueItem[],
    cardHeights: readonly [number, number],
    isMobile: boolean,
) =>
    getToastChannels(queue).reduce(
        (height, channel, index) => height + toastClearance(channel.length, cardHeights[index], isMobile),
        0,
    );
