import type { StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { StorageTabId } from 'features/storage/layout/Main/StorageLayout.model';

export interface StorageItemRecordProps {
    tab: StorageTabId;
    items: StorageItemData[];
    canWrite?: boolean;
    onPreview: (id: string) => Promise<void>;
    onRename: (id: string) => void;
    onDownload: (id: string) => Promise<void>;
    onShare: (id: string) => void;
    onMarker: (id: string, color: string | null) => void;
    onRemove: (id: string) => void;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
    pendingAddIds?: Set<string>;
}

export interface PendingConfirm {
    id: string;
}
