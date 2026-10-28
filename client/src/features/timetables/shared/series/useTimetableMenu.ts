import { useState } from 'react';
import { useRowMenu } from 'components';

export function useTimetableMenu(pendingIds?: Set<string>) {
    const { menu, setMenu, openMenu, closeMenu, setAnchor } = useRowMenu(pendingIds);
    const [loadingId, setLoadingId] = useState<string | null>(null);

    const runModify = <T>(id: T, onModify: (id: T) => void) => {
        setLoadingId(menu?.id ?? null);
        setTimeout(() => {
            setMenu(null);
            setLoadingId(null);
            onModify(id);
        }, 1000);
    };

    return { menu, loadingId, openMenu, closeMenu, setAnchor, runModify };
}
