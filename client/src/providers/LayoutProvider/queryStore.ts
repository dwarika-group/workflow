type Listener = () => void;

const listeners = new Set<Listener>();
let currentQuery = '';

export function setStoreQuery(query: string): void {
    if (query === currentQuery) return;
    currentQuery = query;
    listeners.forEach((listener) => listener());
}

export function getStoreQuery(): string {
    return currentQuery;
}

export function subscribeQuery(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
