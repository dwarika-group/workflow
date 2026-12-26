import { useEffect, useRef } from 'react';

export type TabSyncReason = 'storage' | 'wake' | 'hide';

export const TAB_SYNC_HALT = 'halt';

export type TabSyncResult = void | typeof TAB_SYNC_HALT;

export const TabSyncOrder = {
    session: 0,
    pin: 1,
    activity: 2,
} as const;

export type TabSyncOrder = (typeof TabSyncOrder)[keyof typeof TabSyncOrder];

export interface TabSyncParticipant {
    order: TabSyncOrder;
    watches: (key: string | null) => boolean;
    reconcile: (reason: TabSyncReason) => TabSyncResult;
}

const participants = new Set<TabSyncParticipant>();
let detach: (() => void) | null = null;
let attachedTo: Window | null = null;

function dispatch(reason: TabSyncReason, key: string | null = null) {
    const ordered = [...participants].sort((a, b) => a.order - b.order);
    for (const participant of ordered) {
        if (!participants.has(participant)) continue;
        if (reason === 'storage' && !participant.watches(key)) continue;
        let result: TabSyncResult = undefined;
        try {
            result = participant.reconcile(reason);
        } catch (cause) {
            console.error(cause);
        }
        if (result === TAB_SYNC_HALT) return;
    }
}

function attach() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (detach && attachedTo === window) return;
    detach?.();
    attachedTo = window;
    const onStorage = (event: StorageEvent) => dispatch('storage', event.key);
    const onWake = () => dispatch(document.visibilityState === 'hidden' ? 'hide' : 'wake');
    const onHide = () => dispatch('hide');
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onWake);
    window.addEventListener('pageshow', onWake);
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onWake);
    document.addEventListener('resume', onWake);
    detach = () => {
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('focus', onWake);
        window.removeEventListener('pageshow', onWake);
        window.removeEventListener('pagehide', onHide);
        document.removeEventListener('visibilitychange', onWake);
        document.removeEventListener('resume', onWake);
        detach = null;
        attachedTo = null;
    };
}

export function joinTabSync(participant: TabSyncParticipant): () => void {
    participants.add(participant);
    attach();
    return () => {
        participants.delete(participant);
        if (participants.size === 0) detach?.();
    };
}

export function useTabSync(
    order: TabSyncOrder,
    watches: (key: string | null) => boolean,
    reconcile: (reason: TabSyncReason) => TabSyncResult,
) {
    const reconcileRef = useRef(reconcile);
    const watchesRef = useRef(watches);
    useEffect(() => {
        reconcileRef.current = reconcile;
        watchesRef.current = watches;
    });
    useEffect(
        () =>
            joinTabSync({
                order,
                watches: (key) => watchesRef.current(key),
                reconcile: (reason) => reconcileRef.current(reason),
            }),
        [order],
    );
}
