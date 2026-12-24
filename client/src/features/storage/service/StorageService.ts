import { api, apiCall, apiUpload, ApiEndpoint, throwOnFailure, writeResult } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { TimeOrder } from 'utils/sortOrder';
import { storageFileUrl } from 'utils/attachmentUrl';
import type { StorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';

interface StorageListPage {
    files: StorageItemData[];
    pagination: PaginationMeta;
}

interface GetListParams {
    tab: 'home' | 'received';
    page?: number;
    order?: TimeOrder;
    year?: number | 'Throughout';
}

export interface StorageModifyPayload {
    name?: string;
    public?: boolean;
    shared_ids?: string[];
}

const yearQuery = (year: GetListParams['year']): Record<string, string> =>
    year === undefined ? {} : { year: String(year) };

export const StorageService = {
    async getList({ tab, page = 1, order = 'NEW', year }: GetListParams): Promise<StorageListPage> {
        const res = await apiCall<StorageListPage>(ApiEndpoint.storage.getList, {
            query: { tab, page: String(page), order, ...yearQuery(year) },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load files');
        return res.data;
    },

    async search({ tab, q, page = 1, order = 'NEW', year }: GetListParams & { q: string }): Promise<StorageListPage> {
        const res = await apiCall<StorageListPage>(ApiEndpoint.storage.search, {
            query: { tab, q, page: String(page), order, ...yearQuery(year) },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return res.data;
    },

    async create(files: File[]): Promise<StorageFileData[]> {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const res = await apiUpload<StorageFileData[]>(ApiEndpoint.storage.create, form);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to upload files');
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
