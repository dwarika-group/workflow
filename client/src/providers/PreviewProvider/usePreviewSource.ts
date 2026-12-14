import { useCallback, useContext, useEffect, useId, useMemo, useRef } from 'react';
import { DialogListBinding } from 'components/Dialog/itemBinding';
import { usePreviewActions } from './PreviewProvider';
import type { PreviewActions, PreviewFile, PreviewSource } from './PreviewProvider.types';

export function usePreviewSource(
    key: string | null,
    files: PreviewFile[],
    { onRemove, removeDisabled = false, itemBinding: explicitBinding }: PreviewActions = {},
): () => Promise<void> {
    const { open, publish, withdraw } = usePreviewActions();
    const owner = useId();
    const onRemoveRef = useRef(onRemove);
    useEffect(() => {
        onRemoveRef.current = onRemove;
    }, [onRemove]);
    const canRemove = !!onRemove;
    const bindItem = useContext(DialogListBinding);
    const itemBinding = useMemo(
        () => explicitBinding ?? (key ? bindItem?.(key) : undefined),
        [bindItem, explicitBinding, key],
    );

    const source = useMemo<PreviewSource>(
        () => ({
            files,
            itemBinding,
            onRemove: canRemove ? (file: PreviewFile) => onRemoveRef.current?.(file) : undefined,
            removeDisabled,
        }),
        [files, itemBinding, canRemove, removeDisabled],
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
