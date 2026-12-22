import { queueSignal } from 'services/apiClient';
import type { DiscreditItem } from 'features/performance/shared/service/PerformanceService';

interface HeldDiscredit {
    id: string;
    item: DiscreditItem | null;
}

let holds: HeldDiscredit[] = [];
const releaseListeners = new Set<() => void>();

export function holdSearchedDiscredit(id: string, item: DiscreditItem | null): () => void {
    const hold: HeldDiscredit = { id, item };
    holds = [...holds, hold];
    let released = false;
    return () => {
        if (released) return;
        released = true;
        holds = holds.filter((entry) => entry !== hold);
        releaseListeners.forEach((listener) => listener());
    };
}

export function withHeldDiscredits(list: DiscreditItem[]): DiscreditItem[] {
    if (holds.length === 0) return list;
    const held = new Map(holds.map(({ id, item }) => [id, item]));
    return list.flatMap((entry) => {
        if (!held.has(entry.id)) return [entry];
        const item = held.get(entry.id);
        return item ? [item] : [];
    });
}

export const storedDiscreditIds = (stored: DiscreditItem[], id: string): string[] =>
    stored.some((entry) => entry.id === id) ? [id] : [];

export function onHeldDiscreditReleased(listener: () => void): () => void {
    releaseListeners.add(listener);
    return () => {
        releaseListeners.delete(listener);
    };
}

queueSignal.onClear(() => {
    holds = [];
});
