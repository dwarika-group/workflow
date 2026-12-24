export interface StorageFileData {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    public: boolean;
    shared_ids: string[];
    created_at: string;
    updated_at: string;
}

export interface SharedStorageFileData {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    created_at: string;
    updated_at: string;
    suspended: boolean;
}

export type StorageItemData = StorageFileData | SharedStorageFileData;

export interface StorageItemProps {
    record: StorageItemData;
    isMenuOpen?: boolean;
    index?: number;
    pending?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
}
