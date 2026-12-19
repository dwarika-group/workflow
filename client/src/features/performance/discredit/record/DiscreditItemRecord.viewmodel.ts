import { useMemo } from 'react';
import { useDialog, useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import { BASE_MENU } from './DiscreditItemRecord.model';

export function useDiscreditItemRecordViewModel(
    canWrite: boolean,
    pendingAddIds: Set<string>,
    onEdit: (id: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingAddIds);
    const { writeLocked } = useModuleMode('PERFORMANCE');
    const withdrawConfirm = useDialog<string>();

    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        return lockWriteActions(BASE_MENU, writeLocked);
    }, [canWrite, writeLocked]);

    const handleMenuClick = (itemId: string) => {
        if (!menu || pendingAddIds.has(menu.id)) return;
        const id = menu.id;
        setMenu(null);
        if (itemId === 'edit') onEdit(id);
        if (itemId === 'withdraw') withdrawConfirm.open(id);
    };

    return {
        menu,
        setMenu,
        setAnchor,
        withdrawConfirm,
        menuItems,
        handleMenuOpen: openMenu,
        handleMenuClick,
    };
}
