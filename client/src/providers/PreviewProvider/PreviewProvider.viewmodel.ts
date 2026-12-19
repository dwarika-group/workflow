import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useDialog } from 'components/Dialog/useDialog';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import type { PreviewBinding, PreviewSource, ResolvedPreviewFile } from './PreviewProvider.types';
import { resolveFile } from './PreviewProvider.model';
import { openSession, orderPreviewFiles, previewReuseKey, releasePreviewFiles } from './PreviewProvider.session';
import type { PreviewOwners, PreviewSession } from './PreviewProvider.session';

export interface PreviewInstanceData {
    session: PreviewSession;
    files: ResolvedPreviewFile[];
}

export type PreviewSourceEvent =
    | { kind: 'publish'; binding: Required<PreviewBinding>; source: PreviewSource }
    | { kind: 'withdraw'; binding: Required<PreviewBinding>; owners: PreviewOwners | undefined }
    | { kind: 'rekey'; fromKey: string; toKey: string; owners: PreviewOwners | undefined };

export type PreviewSourceListener = (event: PreviewSourceEvent) => void;

const waitUntil = (at: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, at - Date.now())));

export const resolvePreviewFiles = (
    session: PreviewSession,
    shownFiles: ResolvedPreviewFile[],
    viewerId: string | null,
): Promise<ResolvedPreviewFile[]> => {
    const shown = new Map(
        shownFiles.flatMap((file): [string, ResolvedPreviewFile][] => {
            const reuse = previewReuseKey(file);
            return reuse && !file.error ? [[reuse, file]] : [];
        }),
    );
    return Promise.all(
        orderPreviewFiles(session.source.files).map((file) => {
            const reuse = previewReuseKey(file);
            const existing = reuse ? shown.get(reuse) : undefined;
            return existing ? { ...existing, ...file } : resolveFile(file, viewerId);
        }),
    );
};

export function usePreviewViewModel() {
    const viewerId = useOptionalAuthContext()?.user?.id ?? null;
    const sourcesRef = useRef(new Map<string, PreviewOwners>());
    const listenersRef = useRef(new Set<PreviewSourceListener>());
    const openSeqRef = useRef(0);
    const previewDialog = useDialog<PreviewInstanceData>();
    const instancesRef = useRef(previewDialog.instances);
    useEffect(() => {
        instancesRef.current = previewDialog.instances;
    }, [previewDialog.instances]);

    const emit = useCallback(
        (event: PreviewSourceEvent) => listenersRef.current.forEach((listener) => listener(event)),
        [],
    );

    const subscribe = useCallback((listener: PreviewSourceListener) => {
        listenersRef.current.add(listener);
        return () => {
            listenersRef.current.delete(listener);
        };
    }, []);

    const close = useCallback(() => {
        openSeqRef.current += 1;
        const topmost = instancesRef.current.filter(({ isOpen }) => isOpen).at(-1);
        if (topmost) previewDialog.close(topmost.id);
    }, [previewDialog]);

    const open = useCallback(
        async (nextSource: PreviewSource, binding?: PreviewBinding): Promise<void> => {
            const seq = ++openSeqRef.current;
            const session = openSession(
                nextSource,
                binding,
                binding ? sourcesRef.current.get(binding.key) : undefined,
                Date.now(),
            );
            if (orderPreviewFiles(session.source.files).length === 0) return;
            const files = await resolvePreviewFiles(session, [], viewerId);
            await waitUntil(session.readyAt);
            if (seq !== openSeqRef.current) {
                releasePreviewFiles(files, []);
                return;
            }
            previewDialog.open({ session, files });
        },
        [previewDialog, viewerId],
    );

    const publish = useCallback(
        (binding: Required<PreviewBinding>, nextSource: PreviewSource) => {
            const owners = sourcesRef.current.get(binding.key) ?? new Map<string, PreviewSource>();
            owners.set(binding.owner, nextSource);
            sourcesRef.current.set(binding.key, owners);
            emit({ kind: 'publish', binding, source: nextSource });
        },
        [emit],
    );

    const withdraw = useCallback(
        (binding: Required<PreviewBinding>) => {
            const owners = sourcesRef.current.get(binding.key);
            owners?.delete(binding.owner);
            if (owners?.size === 0) sourcesRef.current.delete(binding.key);
            emit({ kind: 'withdraw', binding, owners });
        },
        [emit],
    );

    const rekey = useCallback(
        (fromKey: string, toKey: string) =>
            emit({ kind: 'rekey', fromKey, toKey, owners: sourcesRef.current.get(toKey) }),
        [emit],
    );

    const isOpen = useMemo(() => previewDialog.instances.some(({ isOpen }) => isOpen), [previewDialog.instances]);

    return { previewDialog, isOpen, viewerId, subscribe, open, publish, withdraw, rekey, close };
}
