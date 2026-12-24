import { useState, useMemo } from 'react';
import { useDialog, useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import type { StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import { isSharedStorageFile } from 'features/storage/layout/Main/StorageLayout.model';
import type { StorageTabId } from 'features/storage/layout/Main/StorageLayout.model';
import { DOWNLOAD_ITEM, REMOVE_ITEM, RENAME_ITEM, SHARE_ITEM } from './StorageItemRecord.model';
import type { PendingConfirm } from './StorageItemRecord.types';

export function useStorageItemRecordViewModel(
    tab: StorageTabId,
    items: StorageItemData[],
    canWrite: boolean,
    pendingAddIds: Set<string> | undefined,
) {
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingAddIds);
    const { writeLocked } = useModuleMode('STORAGE');
    const [downloadingId, setDownloadingId] = useState<string | null>(null);
    const confirm = useDialog<PendingConfirm>();

    const menuItems = useMemo(() => {
        const target = items.find((item) => item.id === menu?.id);
        if (!target) return [] as OptionMenuItem[];
        const isDownloading = downloadingId === target.id;
        const download = { ...DOWNLOAD_ITEM, loading: isDownloading, disabled: isDownloading };
        if (isSharedStorageFile(target)) return target.suspended ? [] : [download];
        if (tab !== 'HOME') return [];
        const isPending = !!pendingAddIds?.has(target.id);
        const writeItems: OptionMenuItem[] = canWrite
            ? [
                  { ...RENAME_ITEM, disabled: isPending },
                  download,
                  { ...SHARE_ITEM, disabled: isPending },
                  { ...REMOVE_ITEM, disabled: isPending },
              ]
            : [download];
        return lockWriteActions(writeItems, writeLocked, [DOWNLOAD_ITEM.id]);
    }, [tab, canWrite, writeLocked, menu, pendingAddIds, items, downloadingId]);

    return {
        menu,
        setMenu,
        setAnchor,
        downloadingId,
        setDownloadingId,
        confirm,
        menuItems,
        handleMenuOpen: openMenu,
    };
}
