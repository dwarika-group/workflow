import { api, apiCall, endpointPath, ApiEndpoint, ApiError, throwOnFailure, writeResult } from 'services/apiClient';
import { formPasswordHeaders } from 'features/chainlists/shared/utility/formPassword';
import type { PaginationMeta } from 'utils/pagination';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { BlueprintRows, NewRowEvent, TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import type { WorkspaceTask } from 'features/chainlists/workspace/series/WorkspaceView.types';

interface RowListResponse {
    blueprints: BlueprintRows[];
}

interface TimelineOptionsResponse {
    blueprints: ChainlistBlueprintData[];
    projects: ChainlistProjectData[];
}

const rowListQuery = (order: 'NEWEST' | 'OLDEST', blueprintId?: string, page?: number) => {
    const params = new URLSearchParams({ order });
    if (blueprintId) params.set('blueprint_id', blueprintId);
    if (page) params.set('page', String(page));
    return params.toString();
};

const rowSearchQuery = (q: string, order: 'NEWEST' | 'OLDEST', blueprintId?: string, page?: number) => {
    const params = new URLSearchParams({ q, order });
    if (blueprintId) params.set('blueprint_id', blueprintId);
    if (page) params.set('page', String(page));
    return params.toString();
};

const workspaceListQuery = (order: 'NEWEST' | 'OLDEST', page?: number) => {
    const params = new URLSearchParams({ order });
    if (page) params.set('page', String(page));
    return params.toString();
};

const workspaceSearchQuery = (q: string, order: 'NEWEST' | 'OLDEST', page?: number) => {
    const params = new URLSearchParams({ q, order });
    if (page) params.set('page', String(page));
    return params.toString();
};

interface WorkspaceListResponse {
    tasks: WorkspaceTask[];
    pagination: PaginationMeta;
}

interface RowCreateResponse {
    row: TaskRow;
    newRows: NewRowEvent[];
}

export class TimelineUnavailableError extends ApiError {
    constructor(message: string) {
        super(message);
        this.name = 'TimelineUnavailableError';
    }
}

export const ChainlistTimelineService = {
    async getOptions(): Promise<TimelineOptionsResponse> {
        const res = await apiCall<TimelineOptionsResponse>(ApiEndpoint.chainlist.timelineOptions);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load timeline options');
        return res.data;
    },

    async listRows(projectId: string, order: 'NEWEST' | 'OLDEST' = 'NEWEST'): Promise<BlueprintRows[]> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineListRows, { projectId })}?${rowListQuery(order)}`,
        );
        if (!res.success || !res.data) {
            if (res.httpStatus === 404 || res.httpStatus === 403) {
                throw new TimelineUnavailableError(res.message || 'Failed to load timeline rows');
            }
            throwOnFailure(res, 'Failed to load timeline rows');
        }
        return res.data.blueprints;
    },

    async listMoreRows(
        projectId: string,
        blueprintId: string,
        page: number,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
    ): Promise<BlueprintRows> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineListMoreRows, { projectId })}?${rowListQuery(order, blueprintId, page)}`,
        );
        if (!res.success || !res.data?.blueprints[0]) throwOnFailure(res, 'Failed to load timeline rows');
        return res.data.blueprints[0];
    },

    async searchRows(projectId: string, q: string, order: 'NEWEST' | 'OLDEST' = 'NEWEST'): Promise<BlueprintRows[]> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineSearchRows, { projectId })}?${rowSearchQuery(q, order)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search timeline rows');
        return res.data.blueprints;
    },

    async searchMoreRows(
        projectId: string,
        blueprintId: string,
        q: string,
        page: number,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
    ): Promise<BlueprintRows> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineSearchMoreRows, { projectId })}?${rowSearchQuery(q, order, blueprintId, page)}`,
        );
        if (!res.success || !res.data?.blueprints[0]) throwOnFailure(res, 'Failed to search timeline rows');
        return res.data.blueprints[0];
    },

    async listWorkspaceTasks(order: 'NEWEST' | 'OLDEST' = 'NEWEST'): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceListTasks)}?${workspaceListQuery(order)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return res.data;
    },

    async listMoreWorkspaceTasks(page: number, order: 'NEWEST' | 'OLDEST' = 'NEWEST'): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceListMoreTasks)}?${workspaceListQuery(order, page)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return res.data;
    },

    async searchWorkspaceTasks(q: string, order: 'NEWEST' | 'OLDEST' = 'NEWEST'): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceSearchTasks)}?${workspaceSearchQuery(q, order)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return res.data;
    },

    async searchMoreWorkspaceTasks(
        q: string,
        page: number,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
    ): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceSearchMoreTasks)}?${workspaceSearchQuery(q, order, page)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return res.data;
    },

    async createRow(
        projectId: string,
        blueprintId: string,
        formData: RowFormFieldInput[],
        { password = null, queueOnOffline = true }: { password?: string | null; queueOnOffline?: boolean } = {},
    ): Promise<RowCreateResponse | null | undefined> {
        const body = { items: formData };
        const params = { projectId, blueprintId };
        const res = await apiCall<RowCreateResponse>(ApiEndpoint.chainlist.timelineRowCreate, {
            body,
            params,
            headers: formPasswordHeaders(password),
            queueOnOffline,
        });
        return writeResult(res, 'Failed to create row');
    },

    async removeRow(projectId: string, rowId: string): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.chainlist.timelineRowRemove, {
            params: { projectId, rowId },
            queueOnOffline: true,
            optimisticIds: [rowId],
        });
        return writeResult(res, 'Failed to remove entry') === undefined ? undefined : null;
    },
};
