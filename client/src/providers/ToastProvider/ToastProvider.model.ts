import type { ModuleId } from 'routes/NavigationContext';
import type { InternalItem } from './ToastProvider.types';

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
    const index = queue.findIndex((entry) => entry.undo === item.undo);
    if (index === -1) return [...queue, startToast(item, now)];

    const active = queue[index];
    if (!item.fixedStart || active.fixedStart || isExiting(active.key)) return [...queue, item];

    const paused = { ...active, enqueuedAt: undefined, elapsedMs: Math.max(0, now - (active.enqueuedAt ?? now)) };
    return [...queue.slice(0, index), item, paused, ...queue.slice(index + 1)];
}

export function replaceToast(
    queue: InternalItem[],
    item: InternalItem,
    now: number,
    isExiting: (key: string) => boolean,
): { queue: InternalItem[]; key: string } | null {
    const current = item.replaceKey
        ? queue.find((entry) => entry.replaceKey === item.replaceKey && !isExiting(entry.key))
        : undefined;
    if (!current) return null;
    const replacement: InternalItem = {
        ...item,
        key: current.key,
        module: current.module,
        enqueuedAt: current.enqueuedAt === undefined ? undefined : now,
        elapsedMs: undefined,
    };
    return { queue: queue.map((entry) => (entry.key === current.key ? replacement : entry)), key: current.key };
}

export function removeToast(queue: InternalItem[], key: string, now: number): InternalItem[] {
    const item = queue.find((entry) => entry.key === key);
    if (!item) return queue;

    const next = queue.filter((entry) => entry.key !== key);
    const promotedIndex = next.findIndex((entry) => entry.undo === item.undo);
    if (promotedIndex !== -1) next[promotedIndex] = startToast(next[promotedIndex], now);
    return next;
}
