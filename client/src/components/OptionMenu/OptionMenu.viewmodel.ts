import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface RowMenuState {
    id: string;
    anchor: HTMLElement;
}

export function useRowMenu<TMenu extends RowMenuState = RowMenuState>(pendingIds?: Set<string>) {
    const [menu, setMenu] = useState<TMenu | null>(null);
    const pendingRef = useRef(false);

    const openMenu = useCallback(
        (id: string, anchor: HTMLElement) => {
            pendingRef.current = !!pendingIds?.has(id);
            setMenu({ id, anchor } as TMenu);
        },
        [pendingIds],
    );

    const closeMenu = useCallback(() => setMenu(null), []);

    const setAnchor = useCallback(
        (anchor: HTMLElement | null) => setMenu((prev) => (anchor && prev ? { ...prev, anchor } : null)),
        [],
    );

    useLayoutEffect(() => {
        if (!pendingIds || !menu || !pendingRef.current) return;
        if (pendingIds.has(menu.id)) return;
        pendingRef.current = false;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMenu(null);
    }, [menu, pendingIds]);

    return { menu, setMenu, openMenu, closeMenu, setAnchor, pendingRef };
}
