import { useEffect, useRef, useState } from 'react';
import { useDialogStackVisibility, DialogPriority } from 'components/Dialog/stack';
import { DEFAULT_COUNTDOWN_MS } from './RestrictDialog.model';
import type { RestrictDialogProps } from './RestrictDialog.types';

export function useRestrictDialogViewModel({
    isOpen,
    releasedAt,
    onExhaust,
}: Pick<RestrictDialogProps, 'isOpen' | 'releasedAt' | 'onExhaust'>) {
    const [remaining, setRemaining] = useState(0);
    const defaultTargetRef = useRef<number | null>(null);

    useDialogStackVisibility(isOpen, DialogPriority.RESTRICT);

    useEffect(() => {
        if (!isOpen) {
            defaultTargetRef.current = null;
            return;
        }
        if (!releasedAt && defaultTargetRef.current === null) {
            defaultTargetRef.current = Date.now() + DEFAULT_COUNTDOWN_MS;
        }
        const target = releasedAt ? releasedAt.getTime() : defaultTargetRef.current!;
        const tick = () => {
            const diff = target - Date.now();
            if (diff <= 0) {
                setRemaining(0);
                onExhaust?.();
            } else setRemaining(diff);
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [isOpen, releasedAt, onExhaust]);

    return { remaining };
}
