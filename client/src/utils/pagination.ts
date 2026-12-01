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
