import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import socket from 'services/socketClient';
import type { SocketChainlistTimelineRow } from 'services/socketClient';
import type { PaginationMeta } from 'utils/pagination';
import type {
    PipelineRepeatingData,
    RepeatingFrequency,
} from 'features/pipelines/repeating/series/RepeatingItem.types';
import type { NewRowEvent } from 'features/chainlists/timeline/series/TimelineView.types';

interface RepeatingListResponse {
    repeating: PipelineRepeatingData[];
    pagination: PaginationMeta;
}

const searchQuery = (q: string, page: number, order: 'NEWEST' | 'OLDEST', year: number | null) => {
    const params = new URLSearchParams({ q, page: String(page), order });
    if (year) params.set('year', String(year));
    return params.toString();
};

interface RepeatingLimitCheckResponse {
    limit_reached: boolean;
}

interface RepeatingCreatePayload {
    project_id: string;
    name: string;
    frequency: RepeatingFrequency;
    starts_at: string;
}

interface RepeatingCreateResponse {
    repeating: PipelineRepeatingData;
    rowEvents: NewRowEvent[];
    newRowEvents: NewRowEvent[];
}

export const RepeatingService = {
    async list(page = 1): Promise<RepeatingListResponse> {
        const res = await api.get<RepeatingListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.listRepeating)}?page=${page}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load repeating chaintasks');
        return res.data;
    },

    async search(
        q: string,
        page = 1,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<RepeatingListResponse> {
        const res = await api.get<RepeatingListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.searchRepeating)}?${searchQuery(q, page, order, year)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search repeating chaintasks');
        return res.data;
    },

    async checkLimit(projectId: string, frequency: RepeatingFrequency): Promise<boolean> {
        const params = new URLSearchParams({ project_id: projectId, frequency });
        const res = await api.get<RepeatingLimitCheckResponse>(
            `${endpointPath(ApiEndpoint.pipeline.checkRepeatingLimit)}?${params.toString()}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to check repeating chaintask limit');
        return res.data.limit_reached;
    },

    async create(payload: RepeatingCreatePayload): Promise<PipelineRepeatingData> {
        const res = await apiCall<RepeatingCreateResponse>(ApiEndpoint.pipeline.createRepeating, {
            body: payload,
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create repeating chaintask');
        [...res.data.rowEvents, ...res.data.newRowEvents].forEach(({ project_id, blueprint_id, row }) =>
            socket.emitLocal('chainlists:timeline:row:create', {
                project_id,
                blueprint_id,
                row: { ...row, repeating: null } as unknown as SocketChainlistTimelineRow,
            }),
        );
        return res.data.repeating;
    },

    async discontinue(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.pipeline.discontinueRepeating, undefined, { id });
    },
};
