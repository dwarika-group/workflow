import FolderIcon from '@mui/icons-material/FolderTwoTone';
import ReceivedIcon from '@mui/icons-material/FolderSharedTwoTone';
import type { ReceivedStorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { StorageSummary } from 'providers/AuthProvider';
import type { TimeFilters } from 'providers/LayoutProvider';
import { API_ORIGIN } from 'services/apiOrigin';
import { storageFileUrl } from 'utils/attachmentUrl';

export const TABS = [
    { id: 'OWNED', label: 'Owned', icon: FolderIcon, noun: 'owned file', hint: 'Search owned files…' },
    { id: 'RECEIVED', label: 'Received', icon: ReceivedIcon, noun: 'received file', hint: 'Search received files…' },
] as const;

export type StorageTabId = (typeof TABS)[number]['id'];

export const API_TAB_KEY: Record<StorageTabId, 'owned' | 'received'> = {
    OWNED: 'owned',
    RECEIVED: 'received',
};

export const isReceivedStorageFile = (item: StorageItemData): item is ReceivedStorageFileData => 'suspended' in item;

export const storageStatusLabel = (
    item: StorageItemData,
): 'Private' | 'Shared' | 'Public' | 'Received' | 'Unavailable' => {
    if (isReceivedStorageFile(item)) return item.suspended ? 'Unavailable' : 'Received';
    if (item.public) return 'Public';
    return item.shared_ids.length ? 'Shared' : 'Private';
};

export const storageFileLink = (fileId: string): string =>
    `${API_ORIGIN || window.location.origin}${storageFileUrl(fileId)}`;

export function orderStorageFiles(items: StorageItemData[], { order }: TimeFilters): StorageItemData[] {
    const byId = new Map(items.map((item) => [item.id, item]));
    const date = ({ created_at }: StorageItemData) => Date.parse(created_at);
    const direction = order === 'OLD' ? 1 : -1;
    return [...byId.values()].sort((a, b) => direction * (date(a) - date(b) || a.id.localeCompare(b.id)));
}

export const adjustStorageSummary = (summary: StorageSummary, delta: number): StorageSummary => {
    const used = Math.max(summary.used + delta, 0);
    return { ...summary, used, left: Math.max(summary.limit - used, 0) };
};
