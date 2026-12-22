import dayjs from 'utils/dayjs';
import { computeEndDate } from 'features/performance/analyze/utility/ranges';
import { api, apiCall, endpointPath, ApiEndpoint, throwOnFailure, writeResult } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { TimeOrder } from 'utils/sortOrder';
export type {
    RangeValue,
    GetReportPayload,
    PerformanceResult,
    AttendanceSummary,
    AttendanceDeviceSummary,
    DiscreditItem,
} from './PerformanceService.types';
import type {
    PerformanceResult,
    DiscreditItem,
    DisputeItem,
    TaskCheckpoints,
    GetReportPayload,
} from './PerformanceService.types';
export type { DisputeItem, DisputeStatus } from './PerformanceService.types';

interface BackendDiscredit {
    id: string;
    deductor_id: string;
    deductee_id: string;
    note: string;
    points: number;
    created_at: string;
    updated_at: string;
}

interface DiscreditListPage {
    discredits: BackendDiscredit[];
    pagination: PaginationMeta;
}

interface DisputeListPage {
    disputes: DisputeItem[];
    pagination: PaginationMeta;
}

interface AnalyzeResponse {
    employeeId: string;
    range: { from: string; to: string; days: number };
    grade: string;
    received: TaskCheckpoints;
    delegated: TaskCheckpoints;
    devices: {
        name: string;
        avgIn: string;
        avgOut: string;
        avgWorkingHours: number | null;
        avgBreakHours: number | null;
        score: number;
    }[];
}

export const mapDiscredit = (d: BackendDiscredit): DiscreditItem => ({
    id: d.id,
    deductee_id: d.deductee_id,
    deductor_id: d.deductor_id,
    text: d.note,
    points: d.points,
    timestamp: d.created_at,
});

export const PerformanceService = {
    async getReport(payload: GetReportPayload): Promise<PerformanceResult> {
        const start = dayjs(payload.date);
        const end = computeEndDate(payload.range, start);
        const params = new URLSearchParams({
            from: start.format('YYYY-MM-DD'),
            to: end.format('YYYY-MM-DD'),
        });
        const res = await api.get<AnalyzeResponse>(
            `${endpointPath(ApiEndpoint.performance.analyze, { employeeId: payload.employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load performance');
        const { employeeId, grade, received, delegated, devices, range } = res.data;
        return {
            employee_id: employeeId,
            grade,
            received,
            delegated,
            startDate: dayjs(range.from).format('DD/MM/YYYY'),
            endDate: dayjs(range.to).format('DD/MM/YYYY'),
            attendance: devices.map(({ name, score, avgIn, avgOut, avgWorkingHours, avgBreakHours }) => ({
                name,
                score,
                summary: {
                    avgCheckInTime: avgIn,
                    avgCheckOutTime: avgOut,
                    avgOfficeDuration: Math.round((avgWorkingHours ?? 0) * 60),
                    avgOooDuration: Math.round((avgBreakHours ?? 0) * 60),
                },
            })),
        };
    },

    async listDisputes(
        payload: GetReportPayload,
        page = 1,
        order: TimeOrder = 'NEW',
        q?: string,
    ): Promise<{ disputes: DisputeItem[]; pagination: DisputeListPage['pagination'] }> {
        const start = dayjs(payload.date);
        const end = computeEndDate(payload.range, start);
        const params = new URLSearchParams({
            from: start.format('YYYY-MM-DD'),
            to: end.format('YYYY-MM-DD'),
            page: String(page),
            order,
        });
        if (q) params.set('q', q);
        const endpoint = q ? ApiEndpoint.performance.searchDisputes : ApiEndpoint.performance.listDisputes;
        const res = await api.get<DisputeListPage>(
            `${endpointPath(endpoint, { employeeId: payload.employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load disputes');
        return res.data;
    },

    async listDiscredits(
        deducteeId: string,
        page = 1,
        order: TimeOrder = 'NEW',
    ): Promise<{ discredits: DiscreditItem[]; pagination: DiscreditListPage['pagination'] }> {
        const params = new URLSearchParams({ page: String(page), order });
        const res = await api.get<DiscreditListPage>(
            `${endpointPath(ApiEndpoint.performance.listDiscredits, { deducteeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load discredits');
        return {
            discredits: res.data.discredits.map(mapDiscredit),
            pagination: res.data.pagination,
        };
    },

    async searchDiscredits(
        deducteeId: string,
        q: string,
        page = 1,
        order: TimeOrder = 'NEW',
    ): Promise<{ discredits: DiscreditItem[]; pagination: DiscreditListPage['pagination'] }> {
        const params = new URLSearchParams({ q, page: String(page), order });
        const res = await api.get<DiscreditListPage>(
            `${endpointPath(ApiEndpoint.performance.searchDiscredits, { deducteeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        return {
            discredits: res.data.discredits.map(mapDiscredit),
            pagination: res.data.pagination,
        };
    },

    async createDiscredits(
        payloads: { deductor_id: string; deductee_id: string; text: string; points: number }[],
        optimisticIds: string[],
    ): Promise<DiscreditItem[] | null | undefined> {
        const res = await apiCall<BackendDiscredit[]>(ApiEndpoint.performance.createDiscredits, {
            body: payloads.map(({ text, ...payload }) => ({ ...payload, note: text })),
            queueOnOffline: true,
            optimisticIds,
        });
        const created = writeResult(res, 'Failed to create discredits');
        return created && created.map(mapDiscredit);
    },

    async modifyDiscredit(
        id: string,
        payload: { text: string; points: number },
    ): Promise<DiscreditItem | null | undefined> {
        const res = await apiCall<BackendDiscredit>(ApiEndpoint.performance.updateDiscredit, {
            body: { note: payload.text, points: payload.points },
            params: { id },
            queueOnOffline: true,
        });
        const discredit = writeResult(res, 'Failed to update discredit');
        return discredit && mapDiscredit(discredit);
    },

    async withdrawDiscredit(id: string): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.performance.withdrawDiscredit, { params: { id }, queueOnOffline: true });
        return writeResult(res, 'Failed to withdraw discredit') === undefined ? undefined : null;
    },
};
