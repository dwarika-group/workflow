import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AVAILABILITY_MESSAGES, queueSignal } from 'services/apiClient';
import { releaseAllPendingChanges } from 'services/indexedDb';
import { Restriction } from '@shared/restriction';
import { useNavigationContext } from 'routes/NavigationContext';
import type { ModuleId } from 'routes/NavigationContext';
import { TOAST_EXIT_MS } from './ToastStack.model';
import { appendToast, heldModulesOf, removeToast, replaceToast, restoreDestination } from './ToastProvider.model';
import type { EnqueueOptions, InternalItem } from './ToastProvider.types';
import { TOAST_TTL } from 'config/env';

export function useToastViewModel() {
    const [queue, setQueue] = useState<InternalItem[]>([]);
    const [exitingKeys, setExitingKeys] = useState<Map<string, 'dismiss' | 'undo'>>(new Map());
    const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
    const queueRef = useRef<InternalItem[]>([]);
    const exitingRef = useRef(new Set<string>());
    const updateQueue = useCallback((next: InternalItem[]) => {
        queueRef.current = next;
        setQueue(next);
    }, []);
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
            updateQueue(removeToast(queueRef.current, key, Date.now()));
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
        [release, settle, updateQueue],
    );

    const handleStartExit = useCallback(
        (key: string, action: 'dismiss' | 'undo') => {
            const index = queueRef.current.findIndex((entry) => entry.key === key);
            if (index === -1 || exitingRef.current.has(key)) return;
            const item = queueRef.current[index];
            item.onLeave?.();
            const pending = timersRef.current.get(key);
            if (pending !== undefined) clearTimeout(pending);
            const isActive = queueRef.current.find((entry) => entry.undo === item.undo)?.key === key;
            if (action === 'dismiss' && (item.commitOnDismiss || !isActive)) {
                commitItem(key);
                return;
            }
            exitingRef.current.add(key);
            setExitingKeys((prev) => new Map(prev).set(key, action));

            // Finish the action even when the auth screen unmounts the toast viewport.
            const timer = setTimeout(() => {
                timersRef.current.delete(key);
                exitingRef.current.delete(key);
                setExitingKeys((prev) => {
                    const next = new Map(prev);
                    next.delete(key);
                    return next;
                });
                if (action === 'dismiss') {
                    commitItem(key);
                } else {
                    updateQueue(removeToast(queueRef.current, key, Date.now()));
                    item?.onUndo?.();
                    settle(key, item, true);
                }
            }, TOAST_EXIT_MS);
            timersRef.current.set(key, timer);
        },
        [commitItem, settle, updateQueue],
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
            enqueuedAt,
            ignoreDeviceActivity,
            global = false,
            replaceKey,
            onLeave,
        }: EnqueueOptions) => {
            if (!onCommit && message === AVAILABILITY_MESSAGES[Restriction.INTERNET_DOWN]) return () => {};
            const safeCommit = onCommit ?? (() => {});
            const key = `${Date.now()}-${Math.random()}`;
            const dismiss = () => handleStartExit(key, 'dismiss');

            if (immediate) {
                safeCommit();
            }
            const item: InternalItem = {
                key,
                message,
                undo: !immediate && undo,
                undoLabel,
                commitOnDismiss,
                enqueuedAt: immediate ? undefined : enqueuedAt,
                fixedStart: !immediate && enqueuedAt !== undefined,
                ignoreDeviceActivity,
                onCommit: immediate ? () => {} : safeCommit,
                onUndo,
                restore,
                replaceKey,
                onLeave,
                showProgress: !immediate && undo,
                module: immediate || global ? undefined : pageRef.current,
            };
            const replaced = replaceToast(queueRef.current, item, Date.now(), (id) => exitingRef.current.has(id));
            if (replaced) {
                const timer = timersRef.current.get(replaced.key);
                if (timer !== undefined) clearTimeout(timer);
                timersRef.current.delete(replaced.key);
                updateQueue(replaced.queue);
                return () => handleStartExit(replaced.key, 'dismiss');
            }
            const next = appendToast(queueRef.current, item, Date.now(), (id) => exitingRef.current.has(id));
            for (const entry of next) {
                if (entry.enqueuedAt !== undefined || exitingRef.current.has(entry.key)) continue;
                const timer = timersRef.current.get(entry.key);
                if (timer !== undefined) clearTimeout(timer);
                timersRef.current.delete(entry.key);
            }
            updateQueue(next);
            const module = item.module;
            if (module) setHolds((prev) => ({ ...prev, [key]: module }));
            return dismiss;
        },
        [handleStartExit, updateQueue],
    );

    useEffect(() => {
        for (const { key, enqueuedAt } of queue) {
            if (enqueuedAt === undefined || timersRef.current.has(key) || exitingRef.current.has(key)) continue;
            const timer = setTimeout(
                () => handleStartExit(key, 'dismiss'),
                Math.max(0, enqueuedAt + TOAST_TTL - Date.now()),
            );
            timersRef.current.set(key, timer);
        }
    }, [handleStartExit, queue]);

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
            exitingRef.current.clear();
            updateQueue([]);
            setExitingKeys(new Map());
            setHolds({});
            releaseAllPendingChanges();
        });
    }, [updateQueue]);

    const undoCount = queue.filter((item) => item.undo).length;
    useEffect(() => {
        queueSignal.set(undoCount);
    }, [undoCount]);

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
