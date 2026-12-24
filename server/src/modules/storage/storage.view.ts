import { CLOUD_STORAGE_MAX } from 'config/env.config';
import { storageBytes } from 'util/storageLimits';
import type { StorageFileRow, StorageQuotaRow } from './storage.model';

export const shapeStorageFile = (row: StorageFileRow) => ({
    id: row.id,
    employee_id: row.employee_id,
    name: row.name,
    size: row.size,
    mime: row.mime,
    public: row.public,
    shared_ids: row.shares.map((share) => share.employee_id),
    created_at: row.created_at,
    updated_at: row.updated_at,
});

export const shapeReceivedStorageFile = (file: ReturnType<typeof shapeStorageFile>, suspended: boolean) => ({
    id: file.id,
    employee_id: file.employee_id,
    name: file.name,
    size: file.size,
    mime: file.mime,
    created_at: file.created_at,
    updated_at: file.updated_at,
    suspended,
});

export const storageSummary = (quota: StorageQuotaRow | null, used: number) => {
    const limit = storageBytes(Math.min(quota?.storage ?? 0, CLOUD_STORAGE_MAX));
    return {
        enabled: !!quota && quota.deleted_at === null && quota.permissions.length > 0,
        limit,
        used,
        left: Math.max(limit - used, 0),
        max: storageBytes(CLOUD_STORAGE_MAX),
    };
};
