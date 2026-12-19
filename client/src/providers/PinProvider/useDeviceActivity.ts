import { useLayoutEffect, useRef } from 'react';
import { LocalKey, STORAGE_KEY_PREFIX } from 'hooks/useLocalStorage';
import type { useLocalStorage } from 'hooks/useLocalStorage';
import { readAccount, writeAccount } from 'providers/AuthProvider/authAccount';
import type { ToastContextValue } from 'providers/ToastProvider/ToastProvider.types';
import { TOAST_DELAY_MS } from 'providers/ToastProvider/ToastStack.model';
import { markForegroundIntent } from 'services/foregroundActivity';
import { socket } from 'services/socketClient';
import { autoLockDeadline } from './pinLock';
import type { AutoLock } from './pinLock';

const PULSE_INTERVAL_MS = 120_000;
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
    const lastPayload = useRef(-Infinity);
    const recentInput = useRef(0);
    const lastSaved = useRef(0);

    useLayoutEffect(() => {
        if (!active) return;
        const storageKey = `${STORAGE_KEY_PREFIX}:${LocalKey.auth.account}`;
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
            locked = true;
            dismiss();
            lock();
        };
        const persist = () => {
            const now = Date.now();
            const saved = readSaved(now);
            if (lastActivity.current > saved) writeAccount(storage, { active_at: lastActivity.current });
            lastSaved.current = now;
        };
        const pulse = (now: number) => {
            if (!socket.connected || now - lastPayload.current < PULSE_INTERVAL_MS) return;
            lastPayload.current = now;
            socket.volatile.emit('employees:interaction', 'activity');
        };
        const evaluate = (now: number): boolean => {
            if (locked) return false;
            if (unlockedAt === undefined) return true;
            const deadline = autoLockDeadline(preference, lastActivity.current);
            if (deadline === null) return true;
            if (now >= deadline + TOAST_DELAY_MS) {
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
                        const reportFailure = () =>
                            enqueue({ message: 'Could not record the lock Undo.', immediate: true });
                        if (socket.connected) {
                            void socket
                                .timeout(5_000)
                                .emitWithAck('employees:interaction', 'lock-undo')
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
            recentInput.current = now;
            if (event.type !== 'pointermove') markForegroundIntent(now);
            if (now - lastSaved.current >= STORAGE_INTERVAL_MS) persist();
            dismiss();
            evaluate(now);
            pulse(now);
        };
        const onResume = () => {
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
        const onStorage = (event: StorageEvent) => {
            if (event.key === storageKey) onResume();
        };
        const onReconnect = () => {
            onResume();
            const now = Date.now();
            if (!locked && document.visibilityState !== 'hidden' && now - recentInput.current < PULSE_INTERVAL_MS) {
                pulse(now);
            }
        };

        onResume();
        for (const event of INPUT_EVENTS) window.addEventListener(event, onInput, { passive: true, capture: true });
        document.addEventListener('visibilitychange', onResume);
        document.addEventListener('resume', onResume);
        window.addEventListener('pageshow', onResume);
        window.addEventListener('pagehide', persist);
        window.addEventListener('storage', onStorage);
        socket.on('connect', onReconnect);
        return () => {
            clearTimeout(timer);
            dismiss();
            for (const event of INPUT_EVENTS) window.removeEventListener(event, onInput, true);
            document.removeEventListener('visibilitychange', onResume);
            document.removeEventListener('resume', onResume);
            window.removeEventListener('pageshow', onResume);
            window.removeEventListener('pagehide', persist);
            window.removeEventListener('storage', onStorage);
            socket.off('connect', onReconnect);
        };
    }, [active, employeeId, enqueue, lock, preference, storage, unlockedAt]);
}
