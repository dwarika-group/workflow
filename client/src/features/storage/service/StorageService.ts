import type { StorageSummary } from 'providers/AuthProvider';
import { api, apiCall, apiUpload, ApiEndpoint, throwOnFailure, writeResult } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { TimeOrder } from 'utils/sortOrder';
import { storageFileUrl } from 'utils/attachmentUrl';
import type { StorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';

interface StorageListPage {
    files: StorageItemData[];
    pagination: PaginationMeta;
}

interface StorageUploadResult {
    files: StorageFileData[];
    storage?: StorageSummary;
}

interface GetListParams {
    tab: 'owned' | 'received';
    page?: number;
    order?: TimeOrder;
    year?: number | 'Throughout';
}

export interface StorageModifyPayload {
    name?: string;
    public?: boolean;
    color?: string | null;
    recipient_ids?: string[];
}

export const StorageService = {
    async getList({ tab, page = 1, order = 'NEW', year }: GetListParams): Promise<StorageListPage> {
        const res = await apiCall<StorageListPage>(ApiEndpoint.storage.getList, {
            query: { tab, year, page, order },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load files');
        return res.data;
    },

    async search({ tab, q, page = 1, order = 'NEW', year }: GetListParams & { q: string }): Promise<StorageListPage> {
        const res = await apiCall<StorageListPage>(ApiEndpoint.storage.search, {
            query: { tab, q, year, page, order },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return res.data;
    },

    async create(files: File[]): Promise<StorageUploadResult> {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const res = await apiUpload<StorageUploadResult>(ApiEndpoint.storage.create, form);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to upload files.');
        return res.data;
    },

    async modify(id: string, payload: StorageModifyPayload): Promise<StorageFileData | null | undefined> {
        const res = await apiCall<StorageFileData>(ApiEndpoint.storage.modify, {
            body: payload,
            params: { id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to update file');
    },

    async remove(id: string): Promise<null | undefined> {
        const res = await apiCall<never>(ApiEndpoint.storage.remove, { params: { id }, queueOnOffline: true });
        return writeResult(res, 'Failed to remove file') === undefined ? undefined : null;
    },

    download(id: string): Promise<Blob | null> {
        return api.file(storageFileUrl(id));
    },
};
