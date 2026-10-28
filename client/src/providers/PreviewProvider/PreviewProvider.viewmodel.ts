import { useCallback, useRef, useState } from 'react';
import type { WheelEvent } from 'react';
import { downloadProtectedFile } from 'hooks/useProtectedFile';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import type { PreviewFile, PreviewOpenOptions, ResolvedPreviewFile } from './PreviewProvider.types';
import { downloadFilename, resolveFile } from './PreviewProvider.model';

type RemoveHandler = (file: PreviewFile) => void;

const fileKey = (file: PreviewFile): string => file.url ?? '';

export function usePreviewViewModel() {
    const ownerId = useOptionalAuthContext()?.user?.id ?? null;
    const [files, setFiles] = useState<ResolvedPreviewFile[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [onRemove, setOnRemove] = useState<RemoveHandler | undefined>(undefined);
    const [removeDisabled, setRemoveDisabled] = useState(false);
    const [confirmTarget, setConfirmTarget] = useState<ResolvedPreviewFile | null>(null);
    const cleanupRef = useRef<() => void>(() => {});
    const openKeyRef = useRef<string | undefined>(undefined);

    const cleanup = useCallback(() => {
        cleanupRef.current();
        cleanupRef.current = () => {};
    }, []);

    const open = useCallback(
        async (nextFiles: PreviewFile[], options?: PreviewOpenOptions): Promise<void> => {
            const ordered = [...nextFiles.filter((f) => f.location), ...nextFiles.filter((f) => !f.location)];
            const minDelay = new Promise<void>((r) => setTimeout(r, 1000));
            const [resolved] = await Promise.all([Promise.all(ordered.map((f) => resolveFile(f, ownerId))), minDelay]);

            cleanup();
            cleanupRef.current = () => {
                resolved.forEach((file) => {
                    if (file.revoke) URL.revokeObjectURL(file.src);
                });
            };

            openKeyRef.current = options?.key;
            setOnRemove(() => options?.onRemove);
            setRemoveDisabled(!!options?.removeDisabled);
            setConfirmTarget(null);
            setFiles(resolved);
            setIsOpen(true);
        },
        [cleanup, ownerId],
    );

    const update = useCallback(
        (key: string, nextFiles: PreviewFile[]) => {
            if (openKeyRef.current !== key) return;
            const ordered = [...nextFiles.filter((f) => f.location), ...nextFiles.filter((f) => !f.location)];

            if (ordered.length === 0) {
                cleanup();
                setFiles([]);
                setConfirmTarget(null);
                setIsOpen(false);
                return;
            }

            Promise.all(ordered.map((f) => resolveFile(f, ownerId))).then((resolved) => {
                if (openKeyRef.current !== key) return;
                cleanup();
                cleanupRef.current = () => {
                    resolved.forEach((file) => {
                        if (file.revoke) URL.revokeObjectURL(file.src);
                    });
                };
                setFiles(resolved);
                setConfirmTarget((prev) => (prev && resolved.some((f) => fileKey(f) === fileKey(prev)) ? prev : null));
                setIsOpen(true);
            });
        },
        [cleanup, ownerId],
    );

    const close = useCallback(() => {
        openKeyRef.current = undefined;
        setIsOpen(false);
        setConfirmTarget(null);
    }, []);

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
        if (e.deltaY === 0) return;
        e.currentTarget.scrollLeft += e.deltaY;
    };

    const requestRemove = (index: number) => setConfirmTarget(files[index] ?? null);
    const cancelRemove = () => setConfirmTarget(null);
    const confirmRemove = () => {
        if (confirmTarget) onRemove?.(confirmTarget);
        setConfirmTarget(null);
    };

    const handleDownload = async (file: ResolvedPreviewFile) => {
        const filename = downloadFilename(file);
        if (file.isObjectUrl) {
            const a = document.createElement('a');
            a.href = file.src;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            return;
        }
        if (file.url) await downloadProtectedFile(file.url, filename, ownerId);
    };

    return {
        files,
        isOpen,
        confirmTarget,
        onRemove,
        removeDisabled,
        open,
        update,
        close,
        handleWheel,
        requestRemove,
        cancelRemove,
        confirmRemove,
        handleDownload,
    };
}
