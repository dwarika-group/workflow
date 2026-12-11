import { apiCall, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';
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
}

export const BroadcastService = {
    async getList({ page = 1, order = 'NEWEST' }: GetListParams = {}): Promise<BroadcastListPage> {
        const res = await apiCall<BroadcastListPage>(ApiEndpoint.broadcast.getList, {
            query: { page: String(page), order },
        });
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
    }: {
        q: string;
        page?: number;
        tab?: 'scheduled' | 'sent' | 'all';
        order?: 'NEWEST' | 'OLDEST';
    }): Promise<BroadcastListPage> {
        const res = await apiCall<BroadcastListPage>(ApiEndpoint.broadcast.search, {
            query: { q, page: String(page), tab, order },
        });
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
