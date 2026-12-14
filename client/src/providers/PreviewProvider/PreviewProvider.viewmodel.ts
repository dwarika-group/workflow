import { useCallback, useEffect, useRef, useState } from 'react';
import type { WheelEvent } from 'react';
import { downloadProtectedFile } from 'hooks/useProtectedFile';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import type { PreviewBinding, PreviewSource, ResolvedPreviewFile } from './PreviewProvider.types';
import { downloadFilename, resolveFile } from './PreviewProvider.model';
import {
    followPublishedSource,
    followWithdrawnSource,
    isSamePreviewFile,
    openSession,
    orderPreviewFiles,
    previewReuseKey,
    rekeySession,
    releasePreviewFiles,
} from './PreviewProvider.session';
import type { PreviewOwners, PreviewSession } from './PreviewProvider.session';

const waitUntil = (at: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, at - Date.now())));

export function usePreviewViewModel() {
    const viewerId = useOptionalAuthContext()?.user?.id ?? null;
    const sourcesRef = useRef(new Map<string, PreviewOwners>());
    const sessionRef = useRef<PreviewSession | null>(null);
    const filesRef = useRef<ResolvedPreviewFile[]>([]);
    const presentSeqRef = useRef(0);
    const [files, setFiles] = useState<ResolvedPreviewFile[]>([]);
    const [source, setSource] = useState<PreviewSource | null>(null);
    const [isOpen, setIsOpen] = useState(false);
    const [confirmTarget, setConfirmTarget] = useState<ResolvedPreviewFile | null>(null);

    const close = useCallback(() => {
        presentSeqRef.current += 1;
        sessionRef.current = null;
        setIsOpen(false);
        setConfirmTarget(null);
    }, []);

    const present = useCallback(
        async (session: PreviewSession): Promise<void> => {
            const seq = ++presentSeqRef.current;
            sessionRef.current = session;
            setSource(session.source);
            const wanted = orderPreviewFiles(session.source.files);
            if (wanted.length === 0) {
                close();
                return;
            }

            const shown = new Map(
                filesRef.current.flatMap((file): [string, ResolvedPreviewFile][] => {
                    const reuse = previewReuseKey(file);
                    return reuse && !file.error ? [[reuse, file]] : [];
                }),
            );
            const resolved = await Promise.all(
                wanted.map((file) => {
                    const reuse = previewReuseKey(file);
                    const existing = reuse ? shown.get(reuse) : undefined;
                    return existing ? { ...existing, ...file } : resolveFile(file, viewerId);
                }),
            );
            await waitUntil(session.readyAt);

            if (seq !== presentSeqRef.current) {
                releasePreviewFiles(resolved, filesRef.current);
                return;
            }
            releasePreviewFiles(filesRef.current, resolved);
            filesRef.current = resolved;
            setFiles(resolved);
            setConfirmTarget((prev) => (prev && resolved.some((file) => isSamePreviewFile(file, prev)) ? prev : null));
            setIsOpen(true);
        },
        [close, viewerId],
    );

    const open = useCallback(
        (nextSource: PreviewSource, binding?: PreviewBinding) =>
            present(
                openSession(nextSource, binding, binding ? sourcesRef.current.get(binding.key) : undefined, Date.now()),
            ),
        [present],
    );

    const publish = useCallback(
        (binding: Required<PreviewBinding>, nextSource: PreviewSource) => {
            const owners = sourcesRef.current.get(binding.key) ?? new Map<string, PreviewSource>();
            owners.set(binding.owner, nextSource);
            sourcesRef.current.set(binding.key, owners);
            const next = followPublishedSource(sessionRef.current, binding, nextSource);
            if (next) void present(next);
        },
        [present],
    );

    const withdraw = useCallback(
        (binding: Required<PreviewBinding>) => {
            const owners = sourcesRef.current.get(binding.key);
            owners?.delete(binding.owner);
            if (owners?.size === 0) sourcesRef.current.delete(binding.key);
            const next = followWithdrawnSource(sessionRef.current, binding, owners);
            if (next) void present(next);
        },
        [present],
    );

    const rekey = useCallback(
        (fromKey: string, toKey: string) => {
            const next = rekeySession(sessionRef.current, fromKey, toKey, sourcesRef.current.get(toKey));
            if (!next) return;
            if (next.owner) void present(next);
            else {
                sessionRef.current = next;
                setSource(next.source);
            }
        },
        [present],
    );

    const itemBinding = source?.itemBinding;
    useEffect(() => {
        if (!itemBinding) return;
        const dismissMissingItem = () => {
            if (sessionRef.current?.source.itemBinding === itemBinding && !itemBinding.isPresent()) close();
        };
        dismissMissingItem();
        return itemBinding.subscribe(dismissMissingItem);
    }, [close, itemBinding]);

    const releaseShownFiles = useCallback(() => releasePreviewFiles(filesRef.current, []), []);
    useEffect(() => releaseShownFiles, [releaseShownFiles]);

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
        if (e.deltaY === 0) return;
        e.currentTarget.scrollLeft += e.deltaY;
    };

    const requestRemove = (file: ResolvedPreviewFile) => setConfirmTarget(file);
    const cancelRemove = () => setConfirmTarget(null);
    const confirmRemove = () => {
        const target = confirmTarget;
        const current = sessionRef.current?.source;
        setConfirmTarget(null);
        if (target && current?.onRemove && !current.removeDisabled) current.onRemove(target);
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
        if (file.url) await downloadProtectedFile(file.url, filename, viewerId);
    };

    return {
        files,
        isOpen,
        confirmTarget,
        canRemove: !!source?.onRemove,
        removeDisabled: !!source?.removeDisabled,
        open,
        publish,
        withdraw,
        rekey,
        close,
        handleWheel,
        requestRemove,
        cancelRemove,
        confirmRemove,
        handleDownload,
    };
}
