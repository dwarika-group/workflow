import { useLayoutEffect, useRef } from 'react';
import type { useLocalStorage } from 'hooks/useLocalStorage';
import { isAccountStorageKey, isFlushed, readAccount, writeAccount } from 'providers/AuthProvider/authAccount';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { socket } from 'services/socketClient';
import { joinTabSync, TabSyncOrder } from 'services/tabSync';
import { autoLockDeadline } from './pinLock';
import type { AutoLock } from './pinLock';
import { TOAST_TTL } from 'config/env';

const STORAGE_INTERVAL_MS = 5_000;
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove', 'input'] as const;

interface Options {
    employeeId: string;
    active: boolean;
    unlockedAt: number | undefined;
    preference: AutoLock;
    storage: ReturnType<typeof useLocalStorage>;
    enqueue: ToastContextValue['enqueue'];
    lock: () => void;
}

export function useDeviceActivity({ employeeId, active, unlockedAt, preference, storage, enqueue, lock }: Options) {
    const lastActivity = useRef(0);
    const lastSaved = useRef(0);

    useLayoutEffect(() => {
        if (!active) return;
        const readSaved = (now: number) => {
            const { id, active_at } = readAccount(storage);
            return id === employeeId && active_at !== null && active_at <= now ? active_at : 0;
        };
        lastActivity.current = Math.max(lastActivity.current, unlockedAt ?? 0, readSaved(Date.now()));
        let timer: ReturnType<typeof setTimeout> | undefined;
        let dismissToast: (() => void) | undefined;
        let locked = false;

        const dismiss = () => {
            const close = dismissToast;
            dismissToast = undefined;
            close?.();
        };
        const lockNow = () => {
            if (isFlushed(storage)) return;
            locked = true;
            dismiss();
            lock();
        };
        const persist = () => {
            if (isFlushed(storage)) return;
            const now = Date.now();
            const saved = readSaved(now);
            if (lastActivity.current > saved) writeAccount(storage, { active_at: lastActivity.current });
            lastSaved.current = now;
        };
        const evaluate = (now: number): boolean => {
            if (locked) return false;
            if (unlockedAt === undefined) return true;
            const deadline = autoLockDeadline(preference, lastActivity.current);
            if (deadline === null) return true;
            if (now >= deadline + TOAST_TTL) {
                lockNow();
                return false;
            }
            if (now < deadline) {
                if (timer === undefined) {
                    timer = setTimeout(() => {
                        timer = undefined;
                        evaluate(Date.now());
                    }, deadline - now);
                }
            } else if (!dismissToast && document.visibilityState !== 'hidden') {
                const close = enqueue({
                    message: 'Lock screen will be enabled',
                    undo: true,
                    commitOnDismiss: true,
                    enqueuedAt: deadline,
                    ignoreDeviceActivity: true,
                    onCommit: () => {
                        if (dismissToast === close) lockNow();
                    },
                    onUndo: () => {
                        if (dismissToast !== close) return;
                        dismissToast = undefined;
                        const undoAt = Date.now();
                        lastActivity.current = undoAt;
                        persist();
                        evaluate(undoAt);
                        const reportFailure = () => enqueue({ message: 'Failed to record lock undo', immediate: true });
                        if (socket.connected) {
                            void socket
                                .timeout(5_000)
                                .emitWithAck('employees:lock-undo')
                                .then((recorded) => {
                                    if (!recorded) reportFailure();
                                }, reportFailure);
                        } else reportFailure();
                    },
                });
                dismissToast = close;
            }
            return true;
        };

        const onInput = (event: Event) => {
            if (!event.isTrusted || document.visibilityState === 'hidden') return;
            if (
                typeof Element !== 'undefined' &&
                event.target instanceof Element &&
                event.target.closest('[data-ignore-device-activity]')
            )
                return;
            const now = Date.now();
            if (!evaluate(now)) {
                event.stopImmediatePropagation();
                return;
            }
            lastActivity.current = now;
            if (now - lastSaved.current >= STORAGE_INTERVAL_MS) persist();
            dismiss();
            evaluate(now);
        };
        const onResume = () => {
            if (isFlushed(storage)) return;
            if (document.visibilityState === 'hidden') {
                persist();
                return;
            }
            const now = Date.now();
            const saved = readSaved(now);
            if (saved > lastActivity.current) {
                lastActivity.current = saved;
                dismiss();
            }
            evaluate(now);
        };

        onResume();
        for (const event of INPUT_EVENTS) window.addEventListener(event, onInput, { passive: true, capture: true });
        const leaveTabSync = joinTabSync({
            order: TabSyncOrder.activity,
            watches: isAccountStorageKey,
            reconcile: (reason) => (reason === 'hide' ? persist() : onResume()),
        });
        socket.on('connect', onResume);
        return () => {
            clearTimeout(timer);
            dismiss();
            for (const event of INPUT_EVENTS) window.removeEventListener(event, onInput, true);
            leaveTabSync();
            socket.off('connect', onResume);
        };
    }, [active, employeeId, enqueue, lock, preference, storage, unlockedAt]);
}
