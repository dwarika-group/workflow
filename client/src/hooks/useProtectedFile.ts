import { useEffect, useState } from 'react';
import { api } from 'services/apiClient';
import { getRecord, putRecord, deleteRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import { isChainlistFilePath, isDeviceScreensaverPath, isEmployeeFilePath } from 'utils/attachmentUrl';

export const isProtectedPath = (path: string) =>
    isChainlistFilePath(path) || isEmployeeFilePath(path) || isDeviceScreensaverPath(path);

const FILE_BLOB_STORE: IndexedDbStore = 'SystemFileBlobs';

interface FileBlobRecord {
    id: string;
    blob: Blob;
    created_at: number;
    updated_at: number;
}

const inflight = new Map<string, Promise<Blob | null>>();

export function fetchProtectedBlob(path: string, ownerId?: string | null): Promise<Blob | null> {
    const key = `${ownerId ?? ''}:${path}`;
    const existing = inflight.get(key);
    if (existing) return existing;

    const promise = (async () => {
        if (ownerId) {
            const cached = await getRecord<FileBlobRecord>(ownerId, FILE_BLOB_STORE, path);
            if (cached?.blob) return cached.blob;
        }

        const blob = await api.file(path);
        if (blob && ownerId) {
            putRecord<FileBlobRecord>(ownerId, FILE_BLOB_STORE, { id: path, blob });
        }
        return blob;
    })().finally(() => inflight.delete(key));

    inflight.set(key, promise);
    return promise;
}

export function cacheProtectedBlob(path: string, blob: Blob, ownerId?: string | null): void {
    if (!ownerId || !isProtectedPath(path)) return;
    putRecord<FileBlobRecord>(ownerId, FILE_BLOB_STORE, { id: path, blob });
    evictObjectUrl(path);
}

export function evictProtectedBlob(path: string | undefined | null, ownerId?: string | null): void {
    if (!ownerId || !path || !isProtectedPath(path)) return;
    deleteRecords(ownerId, FILE_BLOB_STORE, [path]);
    evictObjectUrl(path);
}

const objectUrlCache = new Map<string, Promise<string | undefined>>();

function evictObjectUrl(path: string): void {
    for (const key of objectUrlCache.keys()) {
        if (key.endsWith(`:${path}`)) objectUrlCache.delete(key);
    }
}

export function getProtectedFileUrl(path: string, ownerId?: string | null): Promise<string | undefined> {
    const key = `${ownerId ?? ''}:${path}`;
    const cached = objectUrlCache.get(key);
    if (cached) return cached;

    const promise = fetchProtectedBlob(path, ownerId).then((blob) => (blob ? URL.createObjectURL(blob) : undefined));
    objectUrlCache.set(key, promise);
    return promise;
}

export function useProtectedFile(path?: string, ownerIdOverride?: string | null): string | undefined {
    const authCtx = useOptionalAuthContext();
    const ownerId = ownerIdOverride ?? authCtx?.user?.id ?? null;
    const [url, setUrl] = useState<string | undefined>(path && !isProtectedPath(path) ? path : undefined);

    useEffect(() => {
        if (!path) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setUrl(undefined);
            return;
        }
        if (!isProtectedPath(path)) {
            setUrl(path);
            return;
        }

        let cancelled = false;
        setUrl(undefined);

        getProtectedFileUrl(path, ownerId).then((objectUrl) => {
            if (!cancelled) setUrl(objectUrl);
        });

        return () => {
            cancelled = true;
        };
    }, [path, ownerId]);

    return url;
}

export async function downloadProtectedFile(path: string, filename: string, ownerId?: string | null): Promise<boolean> {
    const blob = await fetchProtectedBlob(path, ownerId);
    if (!blob) return false;

    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(objectUrl);
    return true;
}
