import { useState, useMemo } from 'react';
import ModifyIcon from '@mui/icons-material/EditTwoTone';
import SettingsIcon from '@mui/icons-material/SettingsTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';

export function useProjectItemRecordViewModel(
    canWrite: boolean,
    pendingIds: Set<string> | undefined,
    onModify: (id: string) => void,
    onFormSettings: (id: string) => void,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingIds);
    const { writeLocked } = useModuleMode('PIPELINES');
    const [removeTarget, setRemoveTarget] = useState<string | null>(null);

    const menuItems = useMemo(() => {
        if (!canWrite) return [];
        return lockWriteActions(
            [
                {
                    id: 'modify',
                    label: 'Modify',
                    icon: ModifyIcon,
                },
                { id: 'form-settings', label: 'Form settings', icon: SettingsIcon },
                { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const },
            ],
            writeLocked,
        );
    }, [canWrite, writeLocked]);

    const handleMenuClick = (itemId: string) => {
        if (!canWrite || writeLocked || !menu || pendingIds?.has(menu.id)) return;
        const id = menu.id;
        if (itemId === 'modify') {
            setMenu(null);
            onModify(id);
            return;
        }
        setMenu(null);
        if (itemId === 'form-settings') onFormSettings(id);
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
