import type { Dispatch, SetStateAction } from 'react';

export type PageMode = 'append' | 'replace' | 'bootstrap';

export interface PaginationMeta {
    current_page: number;
    total_pages: number;
    has_next: boolean;
}

export function mergeById<T extends { id: string }>(prev: T[], items: T[]): T[] {
    const byId = new Map(prev.map((item) => [item.id, item]));
    for (const item of items) {
        byId.delete(item.id);
        byId.set(item.id, item);
    }
    return [...byId.values()];
}

export function replaceById<T extends { id: string }>(list: T[], item: T): T[] {
    return list.some(({ id }) => id === item.id) ? list.map((entry) => (entry.id === item.id ? item : entry)) : list;
}

export function restoreById<T extends { id: string }>(list: T[], original: T | undefined, index = 0): T[] {
    if (!original) return list;
    if (list.some(({ id }) => id === original.id))
        return list.map((item) => (item.id === original.id ? original : item));
    const at = Math.min(Math.max(index, 0), list.length);
    return [...list.slice(0, at), original, ...list.slice(at)];
}

export function settleTempItems<T extends { id: string }>(prev: T[], tempIds: string[], created: T[]): T[] {
    return created.reduce((next, item, index) => {
        const tempId = tempIds[index];
        if (next.some(({ id }) => id === item.id)) return next.filter(({ id }) => id !== tempId);
        if (next.some(({ id }) => id === tempId)) return next.map((entry) => (entry.id === tempId ? item : entry));
        return [item, ...next];
    }, prev);
}

export function replaceByIdStable<T extends { id: string }>(
    prev: T[],
    items: T[],
    isEqual: (a: T, b: T) => boolean,
): T[] {
    const prevById = new Map(prev.map((i) => [i.id, i]));
    return items.map((item) => {
        const existing = prevById.get(item.id);
        return existing && isEqual(existing, item) ? existing : item;
    });
}

export function jsonEqual<T>(a: T, b: T): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

export const resolveAction = <T>(action: SetStateAction<T>, current: T): T =>
    typeof action === 'function' ? (action as (value: T) => T)(current) : action;

export function applyPageResult<T extends { id: string }>(
    setItems: Dispatch<SetStateAction<T[]>>,
    setPage: Dispatch<SetStateAction<number>>,
    setHasNext: Dispatch<SetStateAction<boolean>>,
    items: T[],
    pagination: PaginationMeta,
    mode: PageMode,
): void {
    setItems((prev) => {
        if (mode === 'replace') return items;
        return mergeById(prev, items);
    });
    setPage(pagination.current_page);
    setHasNext(pagination.has_next);
}
