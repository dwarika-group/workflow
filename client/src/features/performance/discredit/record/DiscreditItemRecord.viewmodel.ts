import { useState, useMemo } from 'react';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import { BASE_MENU, MIN_EDIT_DELAY_MS } from './DiscreditItemRecord.model';

export function useDiscreditItemRecordViewModel(
    canWrite: boolean,
    pendingAddIds: Set<string>,
    onEdit: (id: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingAddIds);
    const { writeLocked } = useModuleMode('PERFORMANCE');
    const [withdrawTarget, setWithdrawTarget] = useState<string | null>(null);
    const [loadingId, setLoadingId] = useState<string | null>(null);

    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        if (menu && pendingAddIds?.has(menu.id)) return BASE_MENU.map((m) => ({ ...m, disabled: true }));
        return lockWriteActions(
            BASE_MENU.map((m) => (m.id === 'edit' && loadingId === menu?.id ? { ...m, loading: true } : m)),
            writeLocked,
        );
    }, [canWrite, writeLocked, menu, pendingAddIds, loadingId]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        if (itemId === 'edit') {
            setLoadingId(id);
            setTimeout(() => {
                setMenu(null);
                setLoadingId(null);
                onEdit(id);
            }, MIN_EDIT_DELAY_MS);
            return;
        }
        setMenu(null);
        if (itemId === 'withdraw') setWithdrawTarget(id);
    };

    return {
        menu,
        setMenu,
        setAnchor,
        withdrawTarget,
        setWithdrawTarget,
        menuItems,
        handleMenuOpen: openMenu,
        handleMenuClick,
    };
}
