type Listener = () => void;

const listeners = new Set<Listener>();
export const SEARCH_MAX_CHARS = 50;

let currentQuery = '';

export function setStoreQuery(query: string): void {
    const limitedQuery = query.slice(0, SEARCH_MAX_CHARS);
    if (limitedQuery === currentQuery) return;
    currentQuery = limitedQuery;
    listeners.forEach((listener) => listener());
}

export function getStoreQuery(): string {
    return currentQuery;
}

export function subscribeQuery(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
