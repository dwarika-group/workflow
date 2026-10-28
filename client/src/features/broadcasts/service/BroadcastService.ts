import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';

interface BroadcastListPage {
    broadcasts: BroadcastItemData[];
    pagination: PaginationMeta;
}

interface CreateBroadcastPayload {
    recipients: string[];
    message: string;
    cc_family: boolean;
    scheduled_at?: string;
    frequency?: string;
}

interface GetListParams {
    page?: number;
    order?: 'NEWEST' | 'OLDEST';
    year?: number;
}

export const BroadcastService = {
    async getList({
        page = 1,
        order = 'NEWEST',
        year = new Date().getFullYear(),
    }: GetListParams = {}): Promise<BroadcastListPage> {
        const params = new URLSearchParams({
            page: String(page),
            order,
            year: String(year),
        });
        const res = await api.get<BroadcastListPage>(`${endpointPath(ApiEndpoint.broadcast.getList)}?${params}`);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load broadcasts');
        return res.data;
    },

    async create(payload: CreateBroadcastPayload): Promise<BroadcastItemData> {
        const res = await apiCall<BroadcastItemData>(ApiEndpoint.broadcast.create, {
            body: payload,
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create broadcast');
        return res.data;
    },

    async searchBroadcasts({
        q,
        page = 1,
        tab = 'all',
        order = 'NEWEST',
        year,
    }: {
        q: string;
        page?: number;
        tab?: 'scheduled' | 'sent' | 'all';
        order?: 'NEWEST' | 'OLDEST';
        year?: number;
    }): Promise<BroadcastListPage> {
        const params = new URLSearchParams({ q, page: String(page), tab, order });
        if (year) params.set('year', String(year));
        const res = await api.get<BroadcastListPage>(`${endpointPath(ApiEndpoint.broadcast.search)}?${params}`);
        if (!res.success || !res.data) throwOnFailure(res, 'Search failed');
        return res.data;
    },

    async withdraw(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.broadcast.withdraw, undefined, { id });
    },

    async discontinue(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.broadcast.discontinue, {}, { id });
    },
};
