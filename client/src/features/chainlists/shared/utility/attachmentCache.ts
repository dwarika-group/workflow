import { chainlistAttachmentUrl } from 'utils/attachmentUrl';
import { fetchProtectedBlob, evictProtectedBlob } from 'hooks/useProtectedFile';
import type { TaskAttachment } from 'features/chainlists/shared/series/Task.types';

export const collectTaskFileUrls = (projectId: string, attachments: TaskAttachment[]): string[] =>
    attachments
        .filter((a): a is Extract<TaskAttachment, { type: 'photo' | 'document' }> => a.type !== 'location')
        .map((a) => chainlistAttachmentUrl(projectId, 'steps', a.url));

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
