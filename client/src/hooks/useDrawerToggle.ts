import { useCallback, useMemo, useState } from 'react';
import { useScopedStorage } from './useScopedStorage';
import type { ScopedKey } from './useLocalStorage';

export interface DrawerToggleValue {
    isOpen: boolean;
    open: () => void;
    close: () => void;
    toggle: () => void;
}

const defaultOpen = () => (window.matchMedia('(min-width:900px)').matches ? 'true' : 'false');

export function useDrawerToggle(key: ScopedKey): DrawerToggleValue {
    const scoped = useScopedStorage();
    const [loadedFor, setLoadedFor] = useState(scoped);
    const [isOpenStr, setIsOpenStr] = useState(() => scoped.get(key, defaultOpen()));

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
    const open = useCallback(() => setIsOpen(true), [setIsOpen]);
    const close = useCallback(() => setIsOpen(false), [setIsOpen]);
    const toggle = useCallback(() => setIsOpen(!isOpen), [setIsOpen, isOpen]);

    return useMemo(() => ({ isOpen, open, close, toggle }), [isOpen, open, close, toggle]);
}
