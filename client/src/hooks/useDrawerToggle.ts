import { useCallback, useMemo, useRef, useState } from 'react';
import { useScopedStorage } from './useScopedStorage';
import type { ScopedKey } from './useLocalStorage';

export interface DrawerToggleValue {
    isOpen: boolean;
    open: () => void;
    close: () => void;
    toggle: () => void;
    setAutomatically: (isOpen: boolean) => void;
    setForViewport: (value?: boolean) => void;
    getInteractionVersion: () => number;
}

export function useDrawerToggle(key: ScopedKey): DrawerToggleValue {
    const scoped = useScopedStorage();
    const [loadedFor, setLoadedFor] = useState(scoped);
    const [isOpenStr, setIsOpenStr] = useState(() => scoped.get(key, 'true'));
    const interactionVersion = useRef(0);

    if (loadedFor !== scoped) {
        setLoadedFor(scoped);
        setIsOpenStr(scoped.get(key, 'true'));
    }

    const isOpen = isOpenStr === 'true';

    const setIsOpen = useCallback(
        (v: boolean) => {
            setIsOpenStr(String(v));
            scoped.set(key, String(v));
        },
        [scoped, key],
    );
    const setForViewport = useCallback(
        (value?: boolean) => {
            setIsOpenStr(value === undefined ? scoped.get(key, 'true') : String(value));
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
        () => ({ isOpen, open, close, toggle, setAutomatically: setIsOpen, setForViewport, getInteractionVersion }),
        [isOpen, open, close, toggle, setIsOpen, setForViewport, getInteractionVersion],
    );
}
