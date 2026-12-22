import { api, apiCall, endpointPath, ApiEndpoint, throwOnFailure, writeResult } from 'services/apiClient';
import type { SocketTask } from 'services/socketClient';
import type { PaginationMeta } from 'utils/pagination';
import type { Frequency } from 'components';
import type { TimeFilters } from 'providers/LayoutProvider';
import type {
    UnplannedTaskData,
    DelegatedTaskData,
    RepeatingTaskData,
    TaskItemData,
} from 'features/checklists/series/Main/ChecklistItem.types';
import type { TimeOrder } from 'utils/sortOrder';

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

export interface BlueprintRecord extends BlueprintRule {
    remarks?: string | null;
}

export type ChecklistTaskRecord = SocketTask;

type BlueprintGroups = Partial<Record<Frequency, BlueprintRule[]>>;

export interface CreateTaskPayload {
    name: string;
    priority: 'HIGH' | 'MEDIUM' | 'LOW';
    doer_id: string;
    planned_at: string;
    backfill_dates?: string[];
    frequency?: 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';
}

const writeTask = async (
    endpoint: ApiEndpoint,
    id: string,
    fallback: string,
    body?: unknown,
): Promise<ChecklistTaskRecord | null | undefined> =>
    writeResult(await apiCall<ChecklistTaskRecord>(endpoint, { body, params: { id }, queueOnOffline: true }), fallback);

const removeTarget = async (endpoint: ApiEndpoint, id: string, fallback: string): Promise<null | undefined> =>
    writeResult(await apiCall<null>(endpoint, { params: { id }, queueOnOffline: true }), fallback);

const listQuery = (page: number, filters?: Pick<TimeFilters, 'order'>): string => {
    const params = new URLSearchParams({ page: String(page) });
    if (filters) params.set('order', filters.order);
    return params.toString();
};

export const ChecklistService = {
    async getUnplanned(page = 1, filters?: Pick<TimeFilters, 'order'>): Promise<TaskListPage<UnplannedTaskData>> {
        const res = await api.get<TaskListPage<Omit<UnplannedTaskData, 'kind'>>>(
            `${endpointPath(ApiEndpoint.checklist.listUnplanned)}?${listQuery(page, filters)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return {
            ...res.data,
            tasks: res.data.tasks.map((t) => ({ ...t, kind: 'unplanned' as const })),
        };
    },

    async getDelegated(page = 1, filters?: Pick<TimeFilters, 'order'>): Promise<TaskListPage<DelegatedTaskData>> {
        const res = await api.get<TaskListPage<Omit<DelegatedTaskData, 'kind'>>>(
            `${endpointPath(ApiEndpoint.checklist.listDelegated)}?${listQuery(page, filters)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return {
            ...res.data,
            tasks: res.data.tasks.map((t) => ({ ...t, kind: 'delegated' as const })),
        };
    },

    async getRepeating(page = 1, filters?: Pick<TimeFilters, 'order'>): Promise<TaskListPage<RepeatingTaskData>> {
        const res = await api.get<TaskListPage<Omit<RepeatingTaskData, 'kind'>>>(
            `${endpointPath(ApiEndpoint.checklist.listRepeating)}?${listQuery(page, filters)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load tasks');
        return {
            ...res.data,
            tasks: res.data.tasks.map((t) => ({ ...t, kind: 'repeating' as const })),
        };
    },

    async create(
        payloads: CreateTaskPayload[],
        optimisticIds: string[],
    ): Promise<ChecklistTaskRecord[] | null | undefined> {
        const res = await apiCall<ChecklistTaskRecord[]>(ApiEndpoint.checklist.create, {
            body: payloads,
            queueOnOffline: true,
            optimisticIds,
        });
        return writeResult(res, 'Failed to create tasks');
    },

    complete(id: string) {
        return writeTask(ApiEndpoint.checklist.complete, id, 'Failed to complete task');
    },

    verify(id: string) {
        return writeTask(ApiEndpoint.checklist.verify, id, 'Failed to verify task');
    },

    postpone(id: string, planned_at: string, remarks?: string) {
        return writeTask(ApiEndpoint.checklist.postpone, id, 'Failed to postpone task', { planned_at, remarks });
    },

    withdraw(id: string) {
        return removeTarget(ApiEndpoint.checklist.withdraw, id, 'Failed to withdraw task');
    },

    discontinue(id: string) {
        return removeTarget(ApiEndpoint.checklist.discontinue, id, 'Failed to discontinue task');
    },

    updateRemarks(id: string, remarks: string) {
        return writeTask(ApiEndpoint.checklist.remarks, id, 'Failed to update remark', { remarks });
    },

    async updateRepeatingRemarks(id: string, remarks: string): Promise<BlueprintRecord | null | undefined> {
        const res = await apiCall<BlueprintRecord>(ApiEndpoint.checklist.repeatingRemarks, {
            body: { remarks },
            params: { id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to update remark');
    },

    revision(id: string, remarks?: string) {
        return writeTask(ApiEndpoint.checklist.revision, id, 'Failed to request revision', { remarks });
    },

    async getBlueprints(): Promise<{ rules: BlueprintRule[] }> {
        const res = await api.get<BlueprintGroups>(endpointPath(ApiEndpoint.checklist.blueprintList));
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load blueprint');
        return { rules: Object.values(res.data).flat() };
    },

    async search(
        q: string,
        type: 'unplanned' | 'repeating' | 'delegated',
        page = 1,
        order: TimeOrder = 'NEW',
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
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return {
            tasks: res.data.tasks.map((t) => ({ ...t, kind: type })) as TaskItemData[],
            pagination: res.data.pagination,
        };
    },
};
