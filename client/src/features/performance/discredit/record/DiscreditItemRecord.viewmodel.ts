import { useState, useMemo } from 'react';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import { BASE_MENU } from './DiscreditItemRecord.model';

export function useDiscreditItemRecordViewModel(
    canWrite: boolean,
    pendingAddIds: Set<string>,
    onEdit: (id: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingAddIds);
    const { writeLocked } = useModuleMode('PERFORMANCE');
    const [withdrawTarget, setWithdrawTarget] = useState<string | null>(null);

    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        if (menu && pendingAddIds?.has(menu.id)) return BASE_MENU.map((m) => ({ ...m, disabled: true }));
        return lockWriteActions(BASE_MENU, writeLocked);
    }, [canWrite, writeLocked, menu, pendingAddIds]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        setMenu(null);
        if (itemId === 'edit') onEdit(id);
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
