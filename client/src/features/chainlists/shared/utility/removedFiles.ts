import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { RowFormField, TaskAttachment } from 'features/chainlists/shared/series/Task.types';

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
): TaskAttachment[] => {
    const kept = attachments.filter((a) => a.type === 'location' || !removed.has(a.url));
    return kept.length === attachments.length ? attachments : kept;
};

export const withoutRemovedFormFiles = (formData: RowFormField[], removed: ReadonlySet<string>): RowFormField[] => {
    let changed = false;
    const next = formData.map((field) => {
        if ((field.type !== 'photos' && field.type !== 'documents') || !Array.isArray(field.data)) return field;
        const kept = field.data.filter((url) => !removed.has(url));
        if (kept.length === field.data.length) return field;
        changed = true;
        return { ...field, data: kept };
    });
    return changed ? next : formData;
};

interface FileRemoval {
    url: string;
    type: 'photo' | 'document';
    remove: () => Promise<unknown>;
    enqueue: (options: EnqueueOptions) => () => void;
}

export const queueFileRemoval = ({ url, type, remove, enqueue }: FileRemoval): void => {
    if (isFileRemoved(url)) return;
    markFileRemoved(url);
    const isDocument = type === 'document';
    enqueue({
        message: isDocument ? 'Document will be removed' : 'Photo will be removed',
        undo: true,
        onCommit: () =>
            remove().catch((error: unknown) => {
                restoreRemovedFile(url);
                enqueue({
                    message:
                        error instanceof Error
                            ? error.message
                            : isDocument
                              ? 'Failed to remove document'
                              : 'Failed to remove photo',
                    immediate: true,
                });
            }),
        onUndo: () => restoreRemovedFile(url),
    });
};
