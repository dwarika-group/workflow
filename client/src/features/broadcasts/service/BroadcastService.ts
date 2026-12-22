import { apiCall, ApiEndpoint, throwOnFailure, writeResult } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type { TimeOrder } from 'utils/sortOrder';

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
    order?: TimeOrder;
}

export const BroadcastService = {
    async getList({ page = 1, order = 'NEW' }: GetListParams = {}): Promise<BroadcastListPage> {
        const res = await apiCall<BroadcastListPage>(ApiEndpoint.broadcast.getList, {
            query: { page: String(page), order },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load broadcasts');
        return res.data;
    },

    async create(
        payload: CreateBroadcastPayload,
        optimisticIds: string[],
    ): Promise<BroadcastItemData | null | undefined> {
        const res = await apiCall<BroadcastItemData>(ApiEndpoint.broadcast.create, {
            body: payload,
            queueOnOffline: true,
            optimisticIds,
        });
        return writeResult(res, 'Failed to schedule broadcast');
    },

    async searchBroadcasts({
        q,
        page = 1,
        tab = 'all',
        order = 'NEW',
    }: {
        q: string;
        page?: number;
        tab?: 'scheduled' | 'sent' | 'all';
        order?: TimeOrder;
    }): Promise<BroadcastListPage> {
        const res = await apiCall<BroadcastListPage>(ApiEndpoint.broadcast.search, {
            query: { q, page: String(page), tab, order },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return res.data;
    },

    async withdraw(id: string): Promise<null | undefined> {
        const res = await apiCall<never>(ApiEndpoint.broadcast.withdraw, { params: { id }, queueOnOffline: true });
        return writeResult(res, 'Failed to withdraw broadcast') === undefined ? undefined : null;
    },

    async discontinue(id: string): Promise<BroadcastItemData | null | undefined> {
        const res = await apiCall<BroadcastItemData>(ApiEndpoint.broadcast.discontinue, {
            body: {},
            params: { id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to discontinue broadcast');
    },
};
