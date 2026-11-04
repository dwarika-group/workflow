import { useState, useMemo } from 'react';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';

export function useRepeatingItemRecordViewModel(canWrite: boolean, onPreview: (id: string) => Promise<void>) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu();
    const { writeLocked } = useModuleMode('PIPELINES');
    const [discontinueTarget, setDiscontinueTarget] = useState<string | null>(null);
    const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

    const menuItems = useMemo((): OptionMenuItem[] => {
        const isLoadingPreview = loadingPreviewId === menu?.id;
        const items: OptionMenuItem[] = [
            {
                id: 'preview',
                label: 'Preview',
                icon: PreviewIcon,
                loading: isLoadingPreview,
                disabled: isLoadingPreview,
            },
        ];
        if (canWrite) {
            items.push({ id: 'discontinue', label: 'Discontinue', icon: SyncDisabledIcon, color: 'error' });
        }
        return lockWriteActions(items, writeLocked, ['preview']);
    }, [canWrite, writeLocked, menu, loadingPreviewId]);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        if (itemId === 'preview') {
            setLoadingPreviewId(id);
            onPreview(id).finally(() => {
                setLoadingPreviewId(null);
                setMenu(null);
            });
            return;
        }
        setMenu(null);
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
