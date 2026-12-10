import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { SearchFilters } from 'providers/LayoutProvider';
import type {
    UnplannedTaskData,
    DelegatedTaskData,
    RepeatingTaskData,
    TaskItemData,
} from 'features/checklists/series/Main/ChecklistItem.types';

type WithoutKind<T> = T extends unknown ? Omit<T, 'kind'> : never;

interface TaskListPage<T> {
    tasks: T[];
    pagination: PaginationMeta;
}

export interface BlueprintRule {
    id: string;
    doer_id: string;
    name: string;
    frequency: string;
}

interface BlueprintList {
    rules: BlueprintRule[];
}

export interface CreateTaskPayload {
    name: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    doer_id: string;
    planned_at: string;
    backfill_dates?: string[];
    frequency?: 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';
}

const listQuery = (page: number, filters?: Pick<SearchFilters, 'order'>): string => {
    const params = new URLSearchParams({ page: String(page) });
    if (filters) params.set('order', filters.order);
    return params.toString();
};

export const ChecklistService = {
    async getUnplanned(page = 1, filters?: Pick<SearchFilters, 'order'>): Promise<TaskListPage<UnplannedTaskData>> {
        const res = await api.get<TaskListPage<Omit<UnplannedTaskData, 'kind'>>>(
            `${endpointPath(ApiEndpoint.checklist.listUnplanned)}?${listQuery(page, filters)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return {
            ...res.data,
            tasks: res.data.tasks.map((t) => ({ ...t, kind: 'unplanned' as const })),
        };
    },

    async getDelegated(page = 1, filters?: Pick<SearchFilters, 'order'>): Promise<TaskListPage<DelegatedTaskData>> {
        const res = await api.get<TaskListPage<Omit<DelegatedTaskData, 'kind'>>>(
            `${endpointPath(ApiEndpoint.checklist.listDelegated)}?${listQuery(page, filters)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return {
            ...res.data,
            tasks: res.data.tasks.map((t) => ({ ...t, kind: 'delegated' as const })),
        };
    },

    async getRepeating(page = 1, filters?: Pick<SearchFilters, 'order'>): Promise<TaskListPage<RepeatingTaskData>> {
        const res = await api.get<TaskListPage<Omit<RepeatingTaskData, 'kind'>>>(
            `${endpointPath(ApiEndpoint.checklist.listRepeating)}?${listQuery(page, filters)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return {
            ...res.data,
            tasks: res.data.tasks.map((t) => ({ ...t, kind: 'repeating' as const })),
        };
    },

    async previewBackfill(payloads: CreateTaskPayload[]): Promise<string[][]> {
        const res = await apiCall<string[][]>(ApiEndpoint.checklist.backfillPreview, { body: payloads });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to preview repeating tasks');
        return res.data;
    },

    async create(payloads: CreateTaskPayload[]): Promise<void> {
        if (payloads.some((item) => item.backfill_dates !== undefined)) {
            const res = await apiCall(ApiEndpoint.checklist.create, { body: payloads });
            if (!res.success) throwOnFailure(res, 'Failed to create repeating tasks');
            return;
        }
        await operationQueue.runOrQueue(ApiEndpoint.checklist.create, payloads);
    },

    async complete(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.complete, undefined, { id });
    },

    async verify(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.verify, undefined, { id });
    },

    async postpone(id: string, planned_at: string, remarks?: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.postpone, { planned_at, remarks }, { id });
    },

    async withdraw(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.withdraw, undefined, { id });
    },

    async discontinue(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.discontinue, undefined, { id });
    },

    async updateRemarks(id: string, remarks: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.remarks, { remarks }, { id });
    },

    async revision(id: string, remarks?: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.checklist.revision, { remarks }, { id });
    },

    async getBlueprint(frequency: string): Promise<BlueprintList> {
        const res = await api.get<BlueprintList>(
            `${endpointPath(ApiEndpoint.checklist.blueprintList)}?frequency=${frequency}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load blueprint');
        return res.data;
    },

    async search(
        q: string,
        type: 'unplanned' | 'repeating' | 'delegated',
        page = 1,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        taskId?: string,
    ): Promise<{
        tasks: TaskItemData[];
        pagination: PaginationMeta;
    }> {
        const params = new URLSearchParams({ q, page: String(page), order });
        if (taskId) params.set('task_id', taskId);
        const res = await api.get<{
            tasks: WithoutKind<TaskItemData>[];
            pagination: PaginationMeta;
        }>(`${endpointPath(ApiEndpoint.checklist.search, { type })}?${params}`);
        if (!res.success || !res.data) throwOnFailure(res, 'Search failed');
        return {
            tasks: res.data.tasks.map((t) => ({ ...t, kind: type })) as TaskItemData[],
            pagination: res.data.pagination,
        };
    },
};
