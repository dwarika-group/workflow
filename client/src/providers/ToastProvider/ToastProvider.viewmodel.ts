import { useState, useEffect, useCallback, useRef } from 'react';
import { queueSignal } from 'services/apiClient';
import { TOAST_DELAY_MS } from './ToastStack.model';
import type { EnqueueOptions, InternalItem } from './ToastProvider.types';

export function useToastViewModel() {
    const [queue, setQueue] = useState<InternalItem[]>([]);
    const [exitingKeys, setExitingKeys] = useState<Map<string, 'dismiss' | 'undo'>>(new Map());
    const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
    const queueRef = useRef(queue);
    useEffect(() => {
        queueRef.current = queue;
    }, [queue]);

    const commitItem = useCallback((key: string) => {
        timersRef.current.delete(key);
        const item = queueRef.current.find((a) => a.key === key);
        setQueue((prev) => prev.filter((a) => a.key !== key));
        if (!item) return;
        Promise.resolve()
            .then(() => item.onCommit())
            .catch(() => item.restore?.());
    }, []);

    const handleStartExit = useCallback((key: string, action: 'dismiss' | 'undo') => {
        const timer = timersRef.current.get(key);
        if (timer !== undefined) {
            clearTimeout(timer);
            timersRef.current.delete(key);
        }
        setExitingKeys((prev) => new Map(prev).set(key, action));
    }, []);

    const enqueue = useCallback(
        ({ message, onCommit, onUndo, restore, undo = false, immediate = false }: EnqueueOptions) => {
            const safeCommit = onCommit ?? (() => {});
            const key = `${Date.now()}-${Math.random()}`;
            const dismiss = () => handleStartExit(key, 'dismiss');

            if (immediate) {
                safeCommit();
                const item: InternalItem = {
                    key,
                    message,
                    undo: false,
                    enqueuedAt: Date.now(),
                    showProgress: false,
                    onCommit: () => {},
                };
                setQueue((prev) => [...prev, item]);
                const timer = setTimeout(dismiss, TOAST_DELAY_MS);
                timersRef.current.set(key, timer);
                return dismiss;
            }
            const item: InternalItem = {
                key,
                message,
                undo,
                enqueuedAt: Date.now(),
                onCommit: safeCommit,
                onUndo,
                restore,
                showProgress: undo,
            };
            setQueue((prev) => [...prev, item]);
            const timer = setTimeout(dismiss, TOAST_DELAY_MS);
            timersRef.current.set(key, timer);
            return dismiss;
        },
        [handleStartExit],
    );

    const handleUndo = useCallback((key: string) => {
        setExitingKeys((prev) => {
            const next = new Map(prev);
            next.delete(key);
            return next;
        });
        const item = queueRef.current.find((a) => a.key === key);
        setQueue((prev) => prev.filter((a) => a.key !== key));
        item?.onUndo?.();
        item?.restore?.();
    }, []);

    const handleDismiss = useCallback(
        (key: string) => {
            setExitingKeys((prev) => {
                const next = new Map(prev);
                next.delete(key);
                return next;
            });
            commitItem(key);
        },
        [commitItem],
    );

    useEffect(() => {
        /* eslint-disable react-hooks/exhaustive-deps */
        return () => {
            timersRef.current.forEach((timer) => clearTimeout(timer));
            timersRef.current.clear();
            queueRef.current.forEach((item) => {
                try {
                    item.onCommit();
                } catch {}
            });
        };
        /* eslint-enable react-hooks/exhaustive-deps */
    }, []);

    useEffect(() => {
        return queueSignal.onClear(() => {
            timersRef.current.forEach((timer) => clearTimeout(timer));
            timersRef.current.clear();
            setQueue([]);
            setExitingKeys(new Map());
        });
    }, []);

    useEffect(() => {
        queueSignal.set(queue.length);
    }, [queue.length]);

    useEffect(() => {
        if (!queue.some((a) => a.undo)) return;
        const handler = (e: BeforeUnloadEvent) => {
            e.preventDefault();
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [queue]);

    return {
        enqueue,
        stack: { queue, exitingKeys, onStartExit: handleStartExit, onUndo: handleUndo, onDismiss: handleDismiss },
    };
}
