import { useState, useMemo } from 'react';
import ModifyIcon from '@mui/icons-material/EditTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';

export function useProjectItemRecordViewModel(
    canWrite: boolean,
    pendingIds: Set<string> | undefined,
    onModify: (id: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingIds);
    const { writeLocked } = useModuleMode('PIPELINES');
    const [removeTarget, setRemoveTarget] = useState<string | null>(null);

    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        const isPending = !!(menu && pendingIds?.has(menu.id));
        return lockWriteActions(
            [
                {
                    id: 'modify',
                    label: 'Modify',
                    icon: ModifyIcon,
                    disabled: isPending,
                },
                { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const, disabled: isPending },
            ],
            writeLocked,
        );
    }, [canWrite, writeLocked, menu, pendingIds]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        if (itemId === 'modify') {
            setMenu(null);
            onModify(id);
            return;
        }
        setMenu(null);
        if (itemId === 'remove') setRemoveTarget(id);
    };

    return {
        menu,
        setAnchor,
        menuItems,
        handleMenuOpen: openMenu,
        handleMenuClick,
        removeTarget,
        setRemoveTarget,
    };
}
