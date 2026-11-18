import { useCallback, useMemo, useRef, useState } from 'react';
import { useScopedStorage } from './useScopedStorage';
import type { ScopedKey } from './useLocalStorage';

export interface DrawerToggleValue {
    isOpen: boolean;
    open: () => void;
    close: () => void;
    toggle: () => void;
    setAutomatically: (isOpen: boolean) => void;
    getInteractionVersion: () => number;
}

const defaultOpen = () => (window.matchMedia('(min-width:900px)').matches ? 'true' : 'false');

export function useDrawerToggle(key: ScopedKey): DrawerToggleValue {
    const scoped = useScopedStorage();
    const [loadedFor, setLoadedFor] = useState(scoped);
    const [isOpenStr, setIsOpenStr] = useState(() => scoped.get(key, defaultOpen()));
    const interactionVersion = useRef(0);

    if (loadedFor !== scoped) {
        setLoadedFor(scoped);
        setIsOpenStr(scoped.get(key, defaultOpen()));
    }

    const isOpen = isOpenStr === 'true';

    const setIsOpen = useCallback(
        (v: boolean) => {
            setIsOpenStr(String(v));
            scoped.set(key, String(v));
        },
        [scoped, key],
    );
    const setManually = useCallback(
        (value: boolean) => {
            interactionVersion.current += 1;
            setIsOpen(value);
        },
        [setIsOpen],
    );
    const open = useCallback(() => setManually(true), [setManually]);
    const close = useCallback(() => setManually(false), [setManually]);
    const toggle = useCallback(() => setManually(!isOpen), [setManually, isOpen]);
    const getInteractionVersion = useCallback(() => interactionVersion.current, []);

    return useMemo(
        () => ({ isOpen, open, close, toggle, setAutomatically: setIsOpen, getInteractionVersion }),
        [isOpen, open, close, toggle, setIsOpen, getInteractionVersion],
    );
}
