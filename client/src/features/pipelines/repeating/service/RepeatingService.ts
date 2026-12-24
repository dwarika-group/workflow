import {
    api,
    apiCall,
    endpointPath,
    ApiEndpoint,
    throwOnFailure,
    toQueryString,
    writeResult,
} from 'services/apiClient';
import socket from 'services/socketClient';
import type { SocketChainlistTimelineRow } from 'services/socketClient';
import type { PaginationMeta } from 'utils/pagination';
import type {
    PipelineRepeatingData,
    RepeatingFrequency,
} from 'features/pipelines/repeating/series/RepeatingItem.types';
import type { NewRowEvent } from 'features/chainlists/timeline/series/TimelineView.types';
import type { TimeOrder } from 'utils/sortOrder';

interface RepeatingListResponse {
    repeating: PipelineRepeatingData[];
    pagination: PaginationMeta;
}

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
    async list(page: number, order: TimeOrder): Promise<RepeatingListResponse> {
        const res = await api.get<RepeatingListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.listRepeating)}?${toQueryString({ page, order })}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load repeating chaintasks');
        return res.data;
    },

    async search(q: string, page: number, order: TimeOrder): Promise<RepeatingListResponse> {
        const params = toQueryString({ q, page, order });
        const res = await api.get<RepeatingListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.searchRepeating)}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search repeating chaintasks');
        return res.data;
    },

    async checkLimit(projectId: string, frequency: RepeatingFrequency): Promise<boolean> {
        const res = await apiCall<RepeatingLimitCheckResponse>(ApiEndpoint.pipeline.checkRepeatingLimit, {
            params: { projectId, frequency },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to check repeating chaintask limit');
        return res.data.limit_reached;
    },

    async create(
        payload: RepeatingCreatePayload,
        optimisticIds: string[],
    ): Promise<PipelineRepeatingData | null | undefined> {
        const res = await apiCall<RepeatingCreateResponse>(ApiEndpoint.pipeline.createRepeating, {
            body: payload,
            queueOnOffline: true,
            optimisticIds,
        });
        const result = writeResult(res, 'Failed to create repeating chaintask');
        if (!result) return result;
        [...result.rowEvents, ...result.newRowEvents].forEach(({ project_id, blueprint_id, row }) =>
            socket.emitLocal('chainlists:timeline:row:create', {
                project_id,
                blueprint_id,
                row: row as unknown as SocketChainlistTimelineRow,
            }),
        );
        return result.repeating;
    },

    async discontinue(id: string): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.pipeline.discontinueRepeating, {
            params: { id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to discontinue repeating chaintask') === undefined ? undefined : null;
    },
};
