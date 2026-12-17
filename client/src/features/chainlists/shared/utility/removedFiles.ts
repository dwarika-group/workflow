import { chainlistFileUrl, isChainlistFile } from 'utils/attachmentUrl';
import type { ChainlistFileLocation } from './chainlistFiles';
import { isFormFileField } from './chainlistFiles';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { RowFormField, TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import { beginChainlistAction } from './pendingPipelineChanges';
import { failureMessage } from 'services/apiClient';

type Listener = () => void;

const listeners = new Set<Listener>();
let removedUrls: ReadonlySet<string> = new Set();

const publishRemovedUrls = (next: ReadonlySet<string>) => {
    removedUrls = next;
    listeners.forEach((listener) => listener());
};

export function markFileRemoved(url: string): void {
    if (removedUrls.has(url)) return;
    publishRemovedUrls(new Set(removedUrls).add(url));
}

export function restoreRemovedFile(url: string): void {
    if (!removedUrls.has(url)) return;
    const next = new Set(removedUrls);
    next.delete(url);
    publishRemovedUrls(next);
}

export function isFileRemoved(url: string): boolean {
    return removedUrls.has(url);
}

export function getRemovedFiles(): ReadonlySet<string> {
    return removedUrls;
}

export function subscribeRemovedFiles(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const withoutRemovedAttachments = (
    attachments: TaskAttachment[],
    removed: ReadonlySet<string>,
    location: ChainlistFileLocation,
): TaskAttachment[] => {
    const kept = attachments.filter((a) => !isChainlistFile(a) || !removed.has(chainlistFileUrl(location, a)));
    return kept.length === attachments.length ? attachments : kept;
};

export const withoutRemovedFormFiles = (
    formData: RowFormField[],
    removed: ReadonlySet<string>,
    location: ChainlistFileLocation,
): RowFormField[] => {
    let changed = false;
    const next = formData.map((field) => {
        if (!isFormFileField(field) || !Array.isArray(field.data)) return field;
        const kept = field.data.filter((value) => !removed.has(chainlistFileUrl(location, value)));
        if (kept.length === field.data.length) return field;
        changed = true;
        return { ...field, data: kept };
    });
    return changed ? next : formData;
};

interface FileRemoval {
    ownerId: string | null | undefined;
    targetId: string;
    url: string;
    type: 'photo' | 'document';
    remove: () => Promise<unknown>;
    enqueue: (options: EnqueueOptions) => () => void;
}

export const queueFileRemoval = ({ ownerId, targetId, url, type, remove, enqueue }: FileRemoval): void => {
    if (isFileRemoved(url)) return;
    const release = beginChainlistAction(ownerId, targetId);
    if (!release) return;
    markFileRemoved(url);
    const isDocument = type === 'document';
    enqueue({
        message: isDocument ? 'Document will be removed' : 'Photo will be removed',
        undo: true,
        onCommit: () =>
            remove()
                .catch((error: unknown) => {
                    restoreRemovedFile(url);
                    enqueue({
                        message: failureMessage(
                            error,
                            isDocument ? 'Failed to remove document' : 'Failed to remove photo',
                        ),
                        immediate: true,
                    });
                })
                .finally(release),
        onUndo: () => {
            restoreRemovedFile(url);
            release();
        },
    });
};
