import dayjs from 'utils/dayjs';
import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
export type {
    RangeValue,
    GetReportPayload,
    PerformanceResult,
    AttendanceSummary,
    AttendanceDeviceSummary,
    DiscreditItem,
} from './PerformanceService.types';
import type {
    RangeValue,
    PerformanceResult,
    DiscreditItem,
    DetailItem,
    ReceivedTasks,
    DelegatedTasks,
    GetReportPayload,
} from './PerformanceService.types';
export type { DetailItem, DetailStatus } from './PerformanceService.types';

interface BackendDiscredit {
    id: string;
    employee_id: string;
    note: string;
    points: number;
    created_at: string;
    updated_at: string;
}

interface DiscreditListPage {
    discredits: BackendDiscredit[];
    pagination: PaginationMeta;
}

interface DetailListPage {
    details: DetailItem[];
    pagination: PaginationMeta;
}

interface AnalyzeResponse {
    employee_id: string;
    received: ReceivedTasks;
    delegated: DelegatedTasks;
    attendance: {
        id: string;
        name: string;
        location: string | null;
        summary: {
            avg_check_in_time: string | null;
            avg_check_out_time: string | null;
            avg_work_duration: number | null;
            avg_break_duration: number | null;
        };
    }[];
}

function computeTaskScore(total: number, completed: number, delayed: number): number {
    if (total === 0) return -100;
    return Math.max(-100, Math.min(0, ((completed + delayed - total) / total) * 100));
}

export function scoreToGrade(score: number): string {
    if (score >= 0) return 'A+';
    if (score >= -10) return 'A-';
    if (score >= -20) return 'B+';
    if (score >= -30) return 'B-';
    if (score >= -40) return 'C+';
    if (score >= -50) return 'C-';
    if (score >= -60) return 'D+';
    if (score >= -70) return 'D-';
    if (score >= -80) return 'E+';
    return 'E-';
}

function computeEndDate(range: RangeValue, start: ReturnType<typeof dayjs>): ReturnType<typeof dayjs> {
    switch (range) {
        case 'WEEKLY':
            return start.add(6, 'day');
        case 'FORTNIGHTLY':
            return start.date() === 1 ? start.date(15) : start.endOf('month').startOf('day');
        case 'MONTHLY':
            return start.endOf('month').startOf('day');
        case 'QUARTERLY':
            return start.add(3, 'month').subtract(1, 'day');
        case 'SEMIANNUALLY':
            return start.add(6, 'month').subtract(1, 'day');
        case 'ANNUALLY':
            return start.add(1, 'year').subtract(1, 'day');
    }
}

export const mapDiscredit = (d: BackendDiscredit): DiscreditItem => ({
    id: d.id,
    employee_id: d.employee_id,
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
        const { employee_id, received, delegated, attendance } = res.data;
        return {
            employee_id,
            received: {
                ...received,
                score: computeTaskScore(received.received, received.completed, received.delayed),
            },
            delegated: {
                ...delegated,
                score: computeTaskScore(delegated.delegated, delegated.completed, delegated.delayed),
            },
            startDate: start.format('DD/MM/YYYY'),
            endDate: end.format('DD/MM/YYYY'),
            attendance: (attendance ?? []).map((d) => ({
                id: d.id,
                name: d.name,
                location: d.location,
                summary: {
                    avgCheckInTime: d.summary.avg_check_in_time ?? 'N/A',
                    avgCheckOutTime: d.summary.avg_check_out_time ?? 'N/A',
                    avgOfficeDuration: d.summary.avg_work_duration ?? 0,
                    avgOooDuration: d.summary.avg_break_duration ?? 0,
                },
            })),
        };
    },

    async listDetails(
        payload: GetReportPayload,
        page = 1,
    ): Promise<{ details: DetailItem[]; pagination: DetailListPage['pagination'] }> {
        const start = dayjs(payload.date);
        const end = computeEndDate(payload.range, start);
        const params = new URLSearchParams({
            from: start.format('YYYY-MM-DD'),
            to: end.format('YYYY-MM-DD'),
            page: String(page),
        });
        const res = await api.get<DetailListPage>(
            `${endpointPath(ApiEndpoint.performance.listDetails, { employeeId: payload.employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load pending tasks');
        return res.data;
    },

    async listDiscredits(
        employeeId: string,
        page = 1,
    ): Promise<{ discredits: DiscreditItem[]; pagination: DiscreditListPage['pagination'] }> {
        const params = new URLSearchParams({ page: String(page) });
        const res = await api.get<DiscreditListPage>(
            `${endpointPath(ApiEndpoint.performance.listDiscredits, { employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load discredits');
        return {
            discredits: res.data.discredits.map(mapDiscredit),
            pagination: res.data.pagination,
        };
    },

    async searchDiscredits(
        employeeId: string,
        q: string,
        page = 1,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year?: number,
    ): Promise<{ discredits: DiscreditItem[]; pagination: DiscreditListPage['pagination'] }> {
        const params = new URLSearchParams({ q, page: String(page), order });
        if (year) params.set('year', String(year));
        const res = await api.get<DiscreditListPage>(
            `${endpointPath(ApiEndpoint.performance.searchDiscredits, { employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Search failed');
        return {
            discredits: res.data.discredits.map(mapDiscredit),
            pagination: res.data.pagination,
        };
    },

    async createDiscredit(
        payloads: {
            employee_id: string;
            text: string;
            points: number;
        }[],
    ): Promise<DiscreditItem[]> {
        const res = await apiCall<BackendDiscredit[]>(ApiEndpoint.performance.createDiscredits, {
            body: payloads.map((payload) => ({
                employee_id: payload.employee_id,
                note: payload.text,
                points: payload.points,
            })),
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create discredit');
        return res.data.map(mapDiscredit);
    },

    async modifyDiscredit(id: string, payload: { text: string; points: number }): Promise<DiscreditItem> {
        const res = await apiCall<BackendDiscredit>(ApiEndpoint.performance.updateDiscredit, {
            body: { note: payload.text, points: payload.points },
            params: { id },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update discredit');
        return mapDiscredit(res.data);
    },

    async withdrawDiscredit(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.performance.withdrawDiscredit, undefined, { id });
    },
};
