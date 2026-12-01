import { useState, useMemo } from 'react';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';

export function useRepeatingItemRecordViewModel(canWrite: boolean, onPreview: (id: string) => void) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu();
    const { writeLocked } = useModuleMode('PIPELINES');
    const [discontinueTarget, setDiscontinueTarget] = useState<string | null>(null);

    const menuItems = useMemo((): OptionMenuItem[] => {
        const items: OptionMenuItem[] = [
            {
                id: 'preview',
                label: 'Preview',
                icon: PreviewIcon,
            },
        ];
        if (canWrite) {
            items.push({ id: 'discontinue', label: 'Discontinue', icon: SyncDisabledIcon, color: 'error' });
        }
        return lockWriteActions(items, writeLocked, ['preview']);
    }, [canWrite, writeLocked]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        setMenu(null);
        if (itemId === 'preview') onPreview(id);
        if (itemId === 'discontinue') setDiscontinueTarget(id);
    };

    return {
        menu,
        setAnchor,
        menuItems,
        handleMenuOpen: openMenu,
        handleMenuClick,
        discontinueTarget,
        setDiscontinueTarget,
    };
}
