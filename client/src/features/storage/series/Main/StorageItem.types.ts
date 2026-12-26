export interface StorageFileData {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    color?: string | null;
    public: boolean;
    recipient_ids: string[];
    created_at: string;
    updated_at: string;
}

export interface ReceivedStorageFileData {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    created_at: string;
    updated_at: string;
    suspended: boolean;
}

export type StorageItemData = StorageFileData | ReceivedStorageFileData;

export interface StorageItemProps {
    record: StorageItemData;
    isMenuOpen?: boolean;
    index?: number;
    pending?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
}

export type StorageFileKind =
    | 'image'
    | 'video'
    | 'audio'
    | 'pdf'
    | 'archive'
    | 'spreadsheet'
    | 'presentation'
    | 'document'
    | 'text'
    | 'code'
    | 'book'
    | 'android'
    | 'app'
    | 'disc'
    | 'font'
    | 'calendar'
    | 'contact'
    | 'email'
    | 'model'
    | 'database'
    | 'key'
    | 'file';
