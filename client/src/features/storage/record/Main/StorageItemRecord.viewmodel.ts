import { useState, useMemo } from 'react';
import { useDialog, useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { lockWriteActions, useModuleMode } from 'providers/AuthProvider';
import type { StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import { isReceivedStorageFile } from 'features/storage/layout/Main/StorageLayout.model';
import type { StorageTabId } from 'features/storage/layout/Main/StorageLayout.model';
import { previewKindOf } from 'providers/PreviewProvider';
import {
    DOWNLOAD_ITEM,
    MARKER_ITEM,
    PREVIEW_ITEM,
    REMOVE_ITEM,
    RENAME_ITEM,
    SHARE_ITEM,
    markerItems,
} from './StorageItemRecord.model';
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
    const [previewingId, setPreviewingId] = useState<string | null>(null);
    const confirm = useDialog<PendingConfirm>();

    const menuItems = useMemo(() => {
        const target = items.find((item) => item.id === menu?.id);
        if (!target) return [] as OptionMenuItem[];
        const isDownloading = downloadingId === target.id;
        const download = { ...DOWNLOAD_ITEM, loading: isDownloading, disabled: isDownloading };
        const isPreviewing = previewingId === target.id;
        const preview: OptionMenuItem[] = previewKindOf(target.name, target.mime)
            ? [{ ...PREVIEW_ITEM, loading: isPreviewing, disabled: isPreviewing }]
            : [];
        if (isReceivedStorageFile(target))
            return target.suspended
                ? []
                : lockWriteActions([...preview, download, REMOVE_ITEM], writeLocked, [
                      PREVIEW_ITEM.id,
                      DOWNLOAD_ITEM.id,
                  ]);
        if (tab !== 'OWNED') return [];
        const isPending = !!pendingAddIds?.has(target.id);
        const writeItems: OptionMenuItem[] = canWrite
            ? [
                  ...preview.map((item) => ({ ...item, disabled: item.disabled || isPending })),
                  { ...MARKER_ITEM, disabled: isPending, items: markerItems(target.color) },
                  { ...RENAME_ITEM, disabled: isPending },
                  download,
                  { ...SHARE_ITEM, disabled: isPending },
                  { ...REMOVE_ITEM, disabled: isPending },
              ]
            : [...preview, download];
        return lockWriteActions(writeItems, writeLocked, [PREVIEW_ITEM.id, DOWNLOAD_ITEM.id]);
    }, [tab, canWrite, writeLocked, menu, pendingAddIds, items, downloadingId, previewingId]);

    return {
        menu,
        setMenu,
        setAnchor,
        downloadingId,
        setDownloadingId,
        setPreviewingId,
        confirm,
        menuItems,
        handleMenuOpen: openMenu,
    };
}
