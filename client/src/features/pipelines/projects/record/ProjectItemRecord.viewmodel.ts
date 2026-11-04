import { useState, useMemo } from 'react';
import ModifyIcon from '@mui/icons-material/EditTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import { MIN_MODIFY_DELAY_MS } from 'features/pipelines/shared/Pipelines.model';

export function useProjectItemRecordViewModel(
    canWrite: boolean,
    pendingIds: Set<string> | undefined,
    onModify: (id: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingIds);
    const { writeLocked } = useModuleMode('PIPELINES');
    const [loadingId, setLoadingId] = useState<string | null>(null);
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
                    loading: loadingId === menu?.id,
                },
                { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const, disabled: isPending },
            ],
            writeLocked,
        );
    }, [canWrite, writeLocked, menu, pendingIds, loadingId]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        if (itemId === 'modify') {
            setLoadingId(id);
            setTimeout(() => {
                setMenu(null);
                setLoadingId(null);
                onModify(id);
            }, MIN_MODIFY_DELAY_MS);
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
