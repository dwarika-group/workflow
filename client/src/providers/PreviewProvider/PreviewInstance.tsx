import { lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { WheelEvent } from 'react';
import { downloadProtectedFile } from 'hooks/useProtectedFile';
import type { ResolvedPreviewFile } from './PreviewProvider.types';
import { downloadFilename } from './previewKinds';
import {
    followPublishedSource,
    followWithdrawnSource,
    isSamePreviewFile,
    orderPreviewFiles,
    rekeySession,
    releasePreviewFiles,
} from './PreviewProvider.session';
import type { PreviewSession } from './PreviewProvider.session';
import { resolvePreviewFiles } from './PreviewProvider.viewmodel';
import type { PreviewInstanceData, PreviewSourceListener } from './PreviewProvider.viewmodel';

const PreviewDialog = lazy(() => import('components/Dialog/PreviewDialog').then((m) => ({ default: m.PreviewDialog })));

const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    if (e.deltaY === 0) return;
    e.currentTarget.scrollLeft += e.deltaY;
};

export default function PreviewInstance({
    data,
    isOpen,
    close,
    viewerId,
    subscribe,
}: {
    data: PreviewInstanceData;
    isOpen: boolean;
    close: () => void;
    viewerId: string | null;
    subscribe: (listener: PreviewSourceListener) => () => void;
}) {
    const sessionRef = useRef(data.session);
    const filesRef = useRef(data.files);
    const presentSeqRef = useRef(0);
    const isOpenRef = useRef(isOpen);
    const [files, setFiles] = useState(data.files);
    const [source, setSource] = useState(data.session.source);
    const [confirmTarget, setConfirmTarget] = useState<ResolvedPreviewFile | null>(null);

    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    const present = useCallback(
        async (session: PreviewSession) => {
            const seq = ++presentSeqRef.current;
            sessionRef.current = session;
            setSource(session.source);
            if (orderPreviewFiles(session.source.files).length === 0) {
                close();
                return;
            }
            const resolved = await resolvePreviewFiles(session, filesRef.current, viewerId);
            if (seq !== presentSeqRef.current || !isOpenRef.current) {
                releasePreviewFiles(resolved, filesRef.current);
                return;
            }
            releasePreviewFiles(filesRef.current, resolved);
            filesRef.current = resolved;
            setFiles(resolved);
            setConfirmTarget((prev) => (prev && resolved.some((file) => isSamePreviewFile(file, prev)) ? prev : null));
        },
        [close, viewerId],
    );

    useEffect(
        () =>
            subscribe((event) => {
                if (!isOpenRef.current) return;
                const session = sessionRef.current;
                if (event.kind === 'publish') {
                    const next = followPublishedSource(session, event.binding, event.source);
                    if (next) void present(next);
                    return;
                }
                if (event.kind === 'withdraw') {
                    const next = followWithdrawnSource(session, event.binding, event.owners);
                    if (next) void present(next);
                    return;
                }
                const next = rekeySession(session, event.fromKey, event.toKey, event.owners);
                if (!next) return;
                if (next.owner) void present(next);
                else {
                    sessionRef.current = next;
                    setSource(next.source);
                }
            }),
        [subscribe, present],
    );

    const itemBinding = source.itemBinding;
    useEffect(() => {
        if (!itemBinding) return;
        const dismissMissingItem = () => {
            if (isOpenRef.current && sessionRef.current.source.itemBinding === itemBinding && !itemBinding.isPresent())
                close();
        };
        dismissMissingItem();
        return itemBinding.subscribe(dismissMissingItem);
    }, [close, itemBinding]);

    const mountedRef = useRef(false);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            setTimeout(() => {
                if (!mountedRef.current) releasePreviewFiles(filesRef.current, []);
            }, 0);
        };
    }, []);

    const confirmRemove = () => {
        const target = confirmTarget;
        const current = sessionRef.current.source;
        setConfirmTarget(null);
        if (target && current.onRemove && !current.removeDisabled) current.onRemove(target);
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

    return (
        <PreviewDialog
            isOpen={isOpen}
            files={files}
            canRemove={!!source.onRemove}
            removeDisabled={!!source.removeDisabled}
            hideOptions={!!source.hideOptions}
            confirmTarget={confirmTarget}
            onClose={close}
            onWheel={handleWheel}
            onRequestRemove={setConfirmTarget}
            onCancelRemove={() => setConfirmTarget(null)}
            onConfirmRemove={confirmRemove}
            onDownload={handleDownload}
        />
    );
}
