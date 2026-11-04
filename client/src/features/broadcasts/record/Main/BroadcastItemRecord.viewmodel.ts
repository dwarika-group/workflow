import { useState, useMemo } from 'react';
import ViewIcon from '@mui/icons-material/VisibilityTwoTone';
import ResendIcon from '@mui/icons-material/ReplayTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { useRowMenu } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';

export interface PendingConfirm {
    id: string;
    type: 'withdraw' | 'discontinue';
}

export function useBroadcastItemRecordViewModel(
    items: BroadcastItemData[],
    canWrite: boolean,
    pendingAddIds: Set<string> | undefined,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingAddIds);
    const { writeLocked } = useModuleMode('BROADCASTS');
    const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
    const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

    const menuItems = useMemo(() => {
        const target = items.find((m) => m.id === menu?.id);
        const isRepeating = !!target?.broadcast.frequency;
        const canWithdraw = !isRepeating && (target?.broadcast.is_scheduled ?? false);
        const isPending = !!(menu && pendingAddIds?.has(menu.id));
        const isLoadingPreview = loadingPreviewId === menu?.id;
        const writeItems = canWrite
            ? [
                  { id: 'resend', label: 'Resend', icon: ResendIcon, disabled: isPending },
                  ...(canWithdraw
                      ? [
                            {
                                id: 'withdraw',
                                label: 'Withdraw',
                                icon: DeleteIcon,
                                color: 'error' as const,
                                disabled: isPending,
                            },
                        ]
                      : []),
                  ...(isRepeating
                      ? [
                            {
                                id: 'discontinue',
                                label: 'Discontinue',
                                icon: SyncDisabledIcon,
                                color: 'error' as const,
                                disabled: isPending,
                            },
                        ]
                      : []),
              ]
            : [];
        return [
            { id: 'preview', label: 'Preview', icon: ViewIcon, loading: isLoadingPreview, disabled: isLoadingPreview },
            ...lockWriteActions(writeItems, writeLocked),
        ];
    }, [canWrite, writeLocked, menu, pendingAddIds, items, loadingPreviewId]);

    return {
        menu,
        setMenu,
        setAnchor,
        loadingPreviewId,
        setLoadingPreviewId,
        pendingConfirm,
        setPendingConfirm,
        menuItems,
        handleMenuOpen: openMenu,
    };
}
