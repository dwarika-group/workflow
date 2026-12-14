import type { ModuleId } from 'routes/NavigationContext';
import type { InternalItem } from './ToastProvider.types';
import { VISIBLE_TOASTS } from './ToastStack.model';

export const restoreDestination = (module: ModuleId | undefined, page: ModuleId): ModuleId | null =>
    module && module !== page ? module : null;

export const heldModulesOf = (holds: Record<string, ModuleId>): ModuleId[] => [...new Set(Object.values(holds))];

function startToast(item: InternalItem, now: number): InternalItem {
    return item.enqueuedAt === undefined ? { ...item, enqueuedAt: now - (item.elapsedMs ?? 0) } : item;
}

export function appendToast(
    queue: InternalItem[],
    item: InternalItem,
    now: number,
    isExiting: (key: string) => boolean,
): InternalItem[] {
    if (queue.length < VISIBLE_TOASTS) return [...queue, startToast(item, now)];
    if (!item.fixedStart) return [...queue, item];

    const visible = queue.slice(0, VISIBLE_TOASTS);
    const index = visible.findLastIndex((entry) => !entry.fixedStart && !isExiting(entry.key));
    if (index === -1) return [...queue, item];

    const [paused] = visible.splice(index, 1);
    return [
        item,
        ...visible,
        { ...paused, enqueuedAt: undefined, elapsedMs: Math.max(0, now - (paused.enqueuedAt ?? now)) },
        ...queue.slice(VISIBLE_TOASTS),
    ];
}

export function removeToast(queue: InternalItem[], key: string, now: number): InternalItem[] {
    const index = queue.findIndex((item) => item.key === key);
    if (index === -1) return queue;

    const next = queue.filter((item) => item.key !== key);
    if (index < VISIBLE_TOASTS && next.length >= VISIBLE_TOASTS) {
        const [promoted] = next.splice(VISIBLE_TOASTS - 1, 1);
        next.unshift(startToast(promoted, now));
    }
    return next;
}
