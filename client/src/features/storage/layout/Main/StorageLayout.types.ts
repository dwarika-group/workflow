import type { StorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { ShareDialogDraft } from 'features/storage/dialog/Share/ShareDialog.types';

export interface SearchState {
    scope: object;
    files: StorageItemData[];
    page: number;
    hasNext: boolean;
}

export type StorageUploadInstance = Record<string, never>;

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
