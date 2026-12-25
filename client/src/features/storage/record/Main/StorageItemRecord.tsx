import { OptionMenu, ConfirmDialog, DialogInstances } from 'components';
import { VirtualizedGrid } from 'layouts';
import { StorageItem } from 'features/storage/series/Main';
import type { StorageItemRecordProps } from './StorageItemRecord.types';
import {
    DOWNLOAD_ITEM,
    PREVIEW_ITEM,
    REMOVE_ITEM,
    RENAME_ITEM,
    SHARE_ITEM,
    STORAGE_ITEM_GRID_MIN,
    markerColorOf,
} from './StorageItemRecord.model';
import { useStorageItemRecordViewModel } from './StorageItemRecord.viewmodel';

export default function StorageItemRecord({
    tab,
    items,
    canWrite = true,
    onPreview,
    onRename,
    onDownload,
    onShare,
    onMarker,
    onRemove,
    hasNextPage,
    onReachedEnd,
    pendingAddIds,
}: StorageItemRecordProps) {
    const { menu, setMenu, setAnchor, setDownloadingId, setPreviewingId, confirm, menuItems, handleMenuOpen } =
        useStorageItemRecordViewModel(tab, items, canWrite, pendingAddIds);

    return (
        <>
            <DialogInstances of={confirm}>
                {(pending, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(({ id }) => id === pending.id)}
                        description="Do you really want to remove this file?"
                        onCancel={close}
                        onConfirm={() => {
                            onRemove(pending.id);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    const id = menu.id;
                    if (item.id === PREVIEW_ITEM.id) {
                        setPreviewingId(id);
                        return onPreview(id).finally(() => {
                            setPreviewingId(null);
                            setMenu(null);
                        });
                    }
                    if (item.id === DOWNLOAD_ITEM.id) {
                        setDownloadingId(id);
                        return onDownload(id).finally(() => {
                            setDownloadingId(null);
                            setMenu(null);
                        });
                    }
                    setMenu(null);
                    if (item.id === RENAME_ITEM.id) onRename(id);
                    if (item.id === SHARE_ITEM.id) onShare(id);
                    if (item.id === REMOVE_ITEM.id) confirm.open({ id });
                    const marker = markerColorOf(item.id);
                    if (marker !== undefined) onMarker(id, marker);
                }}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={STORAGE_ITEM_GRID_MIN}
                hasFab={canWrite && tab === 'OWNED'}
                getKey={(file) => file.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(file, index) => (
                    <StorageItem
                        key={file.id}
                        record={file}
                        isMenuOpen={menu?.id === file.id}
                        index={index}
                        pending={pendingAddIds?.has(file.id)}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
