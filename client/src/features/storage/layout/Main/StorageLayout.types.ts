import type { StorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { ShareDialogDraft } from 'features/storage/dialog/Share/ShareDialog.types';
import type { StorageTabId } from './StorageLayout.model';

export interface SearchState {
    scope: object;
    files: StorageItemData[];
    pages: Record<StorageTabId, { page: number; hasNext: boolean }>;
}

export interface StorageRenameInstance {
    fileId: string;
    name: string;
    restored: boolean;
    serverErrors?: Record<string, string[]>;
}

export interface StorageShareInstance {
    fileId: string;
    file: StorageFileData;
    draft: ShareDialogDraft | null;
    serverErrors?: Record<string, string[]>;
}
