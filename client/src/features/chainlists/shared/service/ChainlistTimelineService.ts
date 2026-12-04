import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, ApiError, throwOnFailure } from 'services/apiClient';
import { formPasswordHeaders } from '../utility/formPassword';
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

const rowListQuery = (order: 'NEWEST' | 'OLDEST', year: number | null, blueprintId?: string, page?: number) => {
    const params = new URLSearchParams({ order });
    if (year) params.set('year', String(year));
    if (blueprintId) params.set('blueprint_id', blueprintId);
    if (page) params.set('page', String(page));
    return params.toString();
};

const rowSearchQuery = (
    q: string,
    order: 'NEWEST' | 'OLDEST',
    year: number | null,
    blueprintId?: string,
    page?: number,
) => {
    const params = new URLSearchParams({ q, order });
    if (year) params.set('year', String(year));
    if (blueprintId) params.set('blueprint_id', blueprintId);
    if (page) params.set('page', String(page));
    return params.toString();
};

const workspaceListQuery = (order: 'NEWEST' | 'OLDEST', year: number | null, page?: number) => {
    const params = new URLSearchParams({ order });
    if (year) params.set('year', String(year));
    if (page) params.set('page', String(page));
    return params.toString();
};

const workspaceSearchQuery = (q: string, order: 'NEWEST' | 'OLDEST', year: number | null, page?: number) => {
    const params = new URLSearchParams({ q, order });
    if (year) params.set('year', String(year));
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

export class WorkspaceUnavailableError extends ApiError {
    constructor(message: string) {
        super(message);
        this.name = 'WorkspaceUnavailableError';
    }
}

export const ChainlistTimelineService = {
    async getOptions(): Promise<TimelineOptionsResponse> {
        const res = await apiCall<TimelineOptionsResponse>(ApiEndpoint.chainlist.timelineOptions);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load timeline options');
        return res.data;
    },

    async listRows(
        projectId: string,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<BlueprintRows[]> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineListRows, { projectId })}?${rowListQuery(order, year)}`,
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
        year: number | null = null,
    ): Promise<BlueprintRows> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineListMoreRows, { projectId })}?${rowListQuery(order, year, blueprintId, page)}`,
        );
        if (!res.success || !res.data?.blueprints[0]) throwOnFailure(res, 'Failed to load timeline rows');
        return res.data.blueprints[0];
    },

    async searchRows(
        projectId: string,
        q: string,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<BlueprintRows[]> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineSearchRows, { projectId })}?${rowSearchQuery(q, order, year)}`,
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
        year: number | null = null,
    ): Promise<BlueprintRows> {
        const res = await api.get<RowListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.timelineSearchMoreRows, { projectId })}?${rowSearchQuery(q, order, year, blueprintId, page)}`,
        );
        if (!res.success || !res.data?.blueprints[0]) throwOnFailure(res, 'Failed to search timeline rows');
        return res.data.blueprints[0];
    },

    async listWorkspaceTasks(
        blueprintId: string,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceListTasks, { blueprintId })}?${workspaceListQuery(order, year)}`,
        );
        if (!res.success || !res.data) {
            if (res.httpStatus === 404 || res.httpStatus === 403) {
                throw new WorkspaceUnavailableError(res.message || 'Failed to load tasks');
            }
            throwOnFailure(res, 'Failed to load tasks');
        }
        return res.data;
    },

    async listMoreWorkspaceTasks(
        blueprintId: string,
        page: number,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceListMoreTasks, { blueprintId })}?${workspaceListQuery(order, year, page)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return res.data;
    },

    async searchWorkspaceTasks(
        blueprintId: string,
        q: string,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceSearchTasks, { blueprintId })}?${workspaceSearchQuery(q, order, year)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Search failed');
        return res.data;
    },

    async searchMoreWorkspaceTasks(
        blueprintId: string,
        q: string,
        page: number,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<WorkspaceListResponse> {
        const res = await api.get<WorkspaceListResponse>(
            `${endpointPath(ApiEndpoint.chainlist.workspaceSearchMoreTasks, { blueprintId })}?${workspaceSearchQuery(q, order, year, page)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Search failed');
        return res.data;
    },

    async createRow(
        projectId: string,
        blueprintId: string,
        formData: RowFormFieldInput[],
        { password = null, queueOnOffline = true }: { password?: string | null; queueOnOffline?: boolean } = {},
    ): Promise<RowCreateResponse> {
        const body = { blueprint_id: blueprintId, items: formData };
        const res =
            password || !queueOnOffline
                ? await api.post<RowCreateResponse>(
                      endpointPath(ApiEndpoint.chainlist.timelineRowCreate, { projectId }),
                      body,
                      true,
                      formPasswordHeaders(password),
                  )
                : await apiCall<RowCreateResponse>(ApiEndpoint.chainlist.timelineRowCreate, {
                      body,
                      params: { projectId },
                      queueOnOffline: true,
                  });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create row');
        return res.data;
    },

    async removeRow(projectId: string, rowId: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.chainlist.timelineRowRemove, undefined, { projectId, rowId });
    },
};
