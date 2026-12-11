import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AVAILABILITY_MESSAGES, queueSignal } from 'services/apiClient';
import { useNavigationContext } from 'routes/NavigationContext';
import type { ModuleId } from 'routes/NavigationContext';
import { TOAST_DELAY_MS, TOAST_EXIT_MS } from './ToastStack.model';
import { heldModulesOf, restoreDestination } from './ToastProvider.model';
import type { EnqueueOptions, InternalItem } from './ToastProvider.types';

export function useToastViewModel() {
    const [queue, setQueue] = useState<InternalItem[]>([]);
    const [exitingKeys, setExitingKeys] = useState<Map<string, 'dismiss' | 'undo'>>(new Map());
    const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
    const queueRef = useRef(queue);
    useEffect(() => {
        queueRef.current = queue;
    }, [queue]);
    const { page, navigate } = useNavigationContext();
    const pageRef = useRef(page);
    useEffect(() => {
        pageRef.current = page;
    }, [page]);
    const [holds, setHolds] = useState<Record<string, ModuleId>>({});

    const release = useCallback((key: string) => {
        setHolds((prev) => {
            if (!(key in prev)) return prev;
            const next = { ...prev };
            delete next[key];
            return next;
        });
    }, []);

    const arrivalHoldsRef = useRef<string[]>([]);
    useEffect(() => {
        const keys = arrivalHoldsRef.current;
        arrivalHoldsRef.current = [];
        keys.forEach(release);
    }, [page, release]);

    const settle = useCallback(
        (key: string, item: InternalItem | undefined, reopenForm: boolean) => {
            const destination = reopenForm && item?.restore ? restoreDestination(item.module, pageRef.current) : null;
            if (destination) {
                arrivalHoldsRef.current.push(key);
                navigate(destination);
            } else {
                release(key);
            }
            if (reopenForm) item?.restore?.();
        },
        [navigate, release],
    );

    const commitItem = useCallback(
        (key: string) => {
            timersRef.current.delete(key);
            const item = queueRef.current.find((a) => a.key === key);
            setQueue((prev) => prev.filter((a) => a.key !== key));
            if (!item) {
                release(key);
                return;
            }
            Promise.resolve()
                .then(() => item.onCommit())
                .then(
                    () => settle(key, item, false),
                    () => settle(key, item, true),
                );
        },
        [release, settle],
    );

    const handleStartExit = useCallback(
        (key: string, action: 'dismiss' | 'undo') => {
            const pending = timersRef.current.get(key);
            if (pending !== undefined) clearTimeout(pending);
            if (action === 'dismiss' && queueRef.current.find((entry) => entry.key === key)?.commitOnDismiss) {
                commitItem(key);
                return;
            }
            setExitingKeys((prev) => new Map(prev).set(key, action));

            // Finish the action even when the auth screen unmounts the toast viewport.
            const timer = setTimeout(() => {
                timersRef.current.delete(key);
                setExitingKeys((prev) => {
                    const next = new Map(prev);
                    next.delete(key);
                    return next;
                });
                if (action === 'dismiss') {
                    commitItem(key);
                } else {
                    const item = queueRef.current.find((entry) => entry.key === key);
                    setQueue((prev) => prev.filter((entry) => entry.key !== key));
                    item?.onUndo?.();
                    settle(key, item, true);
                }
            }, TOAST_EXIT_MS);
            timersRef.current.set(key, timer);
        },
        [commitItem, settle],
    );

    const enqueue = useCallback(
        ({
            message,
            onCommit,
            onUndo,
            restore,
            undo = false,
            undoLabel,
            commitOnDismiss,
            immediate = false,
            enqueuedAt = Date.now(),
            ignoreDeviceActivity,
        }: EnqueueOptions) => {
            if (!onCommit && message === AVAILABILITY_MESSAGES.internet_down) return () => {};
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
                undoLabel,
                commitOnDismiss,
                enqueuedAt,
                ignoreDeviceActivity,
                onCommit: safeCommit,
                onUndo,
                restore,
                showProgress: undo,
                module: pageRef.current,
            };
            setQueue((prev) => [...prev, item]);
            setHolds((prev) => ({ ...prev, [key]: pageRef.current }));
            const timer = setTimeout(dismiss, Math.max(0, enqueuedAt + TOAST_DELAY_MS - Date.now()));
            timersRef.current.set(key, timer);
            return dismiss;
        },
        [handleStartExit],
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
            setHolds({});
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

    const heldModules = useMemo(() => heldModulesOf(holds), [holds]);

    return {
        enqueue,
        heldModules,
        stack: { queue, exitingKeys, onStartExit: handleStartExit },
    };
}
