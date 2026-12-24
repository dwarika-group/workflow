import type { StorageFileData } from 'features/storage/series/Main/StorageItem.types';

export interface ShareDialogPayload {
    public: boolean;
    recipient_ids: string[];
}

export interface ShareDialogDraft {
    isPublic: boolean;
    recipientIds: string[];
}

export interface ShareDialogProps {
    isOpen: boolean;
    file: StorageFileData;
    initialData?: ShareDialogDraft | null;
    forceEnable?: boolean;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: ShareDialogPayload) => void;
    onCancel: () => void;
}
