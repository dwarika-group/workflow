import { fetchProtectedBlob, evictProtectedBlob } from 'hooks/useProtectedFile';

export function syncFileCache(previousUrls: string[] | undefined, nextUrls: string[], ownerId: string | null): void {
    if (!ownerId) return;
    const prevSet = new Set(previousUrls ?? []);
    const nextSet = new Set(nextUrls);
    nextSet.forEach((url) => {
        if (!prevSet.has(url)) void fetchProtectedBlob(url, ownerId);
    });
    prevSet.forEach((url) => {
        if (!nextSet.has(url)) evictProtectedBlob(url, ownerId);
    });
}

export function primeFileCache(urls: string[], ownerId: string | null): void {
    if (!ownerId) return;
    urls.forEach((url) => void fetchProtectedBlob(url, ownerId));
}
