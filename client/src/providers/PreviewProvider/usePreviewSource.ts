import { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import { usePreviewActions } from './PreviewProvider';
import type { PreviewActions, PreviewFile, PreviewSource } from './PreviewProvider.types';

export function usePreviewSource(
    key: string | null,
    files: PreviewFile[],
    { onRemove, removeDisabled = false }: PreviewActions = {},
): () => Promise<void> {
    const { open, publish, withdraw } = usePreviewActions();
    const owner = useId();
    const onRemoveRef = useRef(onRemove);
    useEffect(() => {
        onRemoveRef.current = onRemove;
    }, [onRemove]);
    const canRemove = !!onRemove;

    const source = useMemo<PreviewSource>(
        () => ({
            files,
            onRemove: canRemove ? (file: PreviewFile) => onRemoveRef.current?.(file) : undefined,
            removeDisabled,
        }),
        [files, canRemove, removeDisabled],
    );

    useEffect(() => {
        if (!key) return;
        return () => withdraw({ key, owner });
    }, [key, owner, withdraw]);

    useEffect(() => {
        if (key) publish({ key, owner }, source);
    }, [key, owner, source, publish]);

    return useCallback(() => open(source, key ? { key, owner } : undefined), [open, source, key, owner]);
}
